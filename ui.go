// Package sellerui:
//
//	sellerapi.Config{UI: sellerui.New(sellerui.Config{Prefix: "/sell"})}
//
// Routes: GET /sell  GET /sell/admin
// Custom: Config{Title: "Sok Market", Provinces: sellerui.Cambodia, CSS: ":root{--primary:#7a1f3d}", Lang: "km"}
package sellerui

import (
	"bytes"
	"embed"
	"encoding/json"
	"errors"
	"fmt"
	"html/template"
	"maps"
	"net/http"
	"strings"

	"github.com/gin-gonic/gin"
)

//go:embed web
var web embed.FS

var pageTemplate = template.Must(template.ParseFS(web, "web/page.html"))

// sheet [Private]: in every page, Firefox shows a page without style while it waits for a file.
//
//go:embed web/sell.css
var sheet string

// Cambodia [Public]: the provinces, for Config.Provinces.
var Cambodia = []string{"Phnom Penh", "Banteay Meanchey", "Battambang", "Kampong Cham", "Kampong Chhnang", "Kampong Speu", "Kampong Thom", "Kampot", "Kandal", "Kep", "Koh Kong", "Kratie", "Mondulkiri", "Oddar Meanchey", "Pailin", "Preah Sihanouk", "Preah Vihear", "Prey Veng", "Pursat", "Ratanakiri", "Siem Reap", "Stung Treng", "Svay Rieng", "Takeo", "Tboung Khmum"}

// Config [Public]: settings of the pages.
type Config struct {
	Prefix      string            // "/sell" (default)
	Title       string            // "Shops" (default)
	Header      template.HTML     // storefrontui.Header(config), your own bar on top; "" -> one line with the title
	Files       string            // "/api/files", file-api: logo and cover of the shop; "" -> no pictures
	Me          string            // "/api/users/me" of user-api: name and phone are filled in for a new shop
	Addresses   string            // "/api/addresses" of address-api: the address is filled in for a new shop
	KHQR        string            // "/api/shop/khqr", your route with khqrapi.Read: POST a picture, gives {"account", "name"}, and GET KHQR + "/ID.png" gives the picture of a saved one; "" -> only text fields
	NeedKHQR    bool              // true -> a shop is not saved without KHQR or ABA account; your server must refuse it too
	ShopURL     string            // "/s/", the address of the shop is added: link to its public page
	ShopQR      string            // "/qr.svg", added to the public page of the shop: picture of its QR code, storefront-ui has it; "" -> only the link
	VerifyURL   string            // "/profile#check", link "Verify my ID"
	IDCheck     string            // "/api/members/check" of member-api: a new shop first needs an ID document, sent on this page; your server must refuse the shop too
	ReadID      string            // "/api/shop/id", your route with idcardapi.Read: POST a picture, gives {"first_name", "last_name", "birthday", "sex"} and fills in the forms; "" -> the seller writes
	HomeURL     string            // "/" (default), link of the title
	ProductsURL string            // "/shop#/admin/products", where a seller adds products
	OrdersURL   string            // "/shop#/admin"
	Products    string            // "/api/shop/mine", your route: GET ?cursor= gives {"items": [], "next": ""} with the own products, ?counts=1 gives {"all": 12, "orders": 3}: a tab for each key of README "Tabs", then ?tab= is the key; then the page starts with the shop as buyers see it; needs sellerapi.Config{Drafts: true}
	StockAPI    string            // "/api/shop/admin", product-api: a seller adds stock on this page; "" -> no button
	ProductURL  string            // "/shop#/admin/p/", the ID of a product or "new" is added; required with Products
	ChecksURL   string            // "/profile/checks", ID documents of a shop, for the owner
	Notify      string            // "/api/notify", notify-api: new orders on Telegram
	Provinces   []string          // sellerui.Cambodia; nil -> a text field
	Theme       string            // "auto" (default) | "light" | "dark"
	Scale       float64           // 1 (default), 1.25 is bigger
	CSS         string            // ":root{--primary:#a30}"
	Lang        string            // "en" (default) | "km" | "vi" | "zh"
	Texts       map[string]string // {"Open my shop": "Start"}, English text -> your text
}

// Module [Public]: pages for sellers and for the owner of the market.
type Module struct{ config Config }

// New [Public]: creates the pages.
func New(config Config) *Module {
	for value, fallback := range map[*string]string{&config.Prefix: "/sell", &config.Title: "Shops", &config.HomeURL: "/", &config.Theme: "auto", &config.Lang: "en"} {
		if *value == "" {
			*value = fallback
		}
	}
	if config.Scale == 0 {
		config.Scale = 1
	}
	return &Module{config}
}

// Mount [Public]: mounts the pages; called by seller-api.
func (m *Module) Mount(router gin.IRouter, api, login, currency string, fee, credit int64, topUp, payout, admin bool) error {
	c := m.config
	if c.Theme != "auto" && c.Theme != "light" && c.Theme != "dark" {
		return fmt.Errorf("seller-ui: unknown Theme %q", c.Theme)
	}
	if !(c.Scale >= 0.5 && c.Scale <= 3) {
		return errors.New("seller-ui: Scale must be 0.5 to 3")
	}
	if c.Products != "" && c.ProductURL == "" {
		return errors.New("seller-ui: Products needs ProductURL")
	}
	texts := map[string]string{}
	if c.Lang != "en" {
		source, err := web.ReadFile("web/" + c.Lang + ".json")
		if err != nil {
			return fmt.Errorf("seller-ui: unknown Lang %q", c.Lang)
		}
		if err := json.Unmarshal(source, &texts); err != nil {
			return fmt.Errorf("seller-ui: %w", err)
		}
	}
	maps.Copy(texts, c.Texts)
	base := ""
	if group, ok := router.(interface{ BasePath() string }); ok {
		base = strings.TrimRight(group.BasePath(), "/")
	}
	base += c.Prefix
	for path, boss := range map[string]bool{"": false, "/admin": true} {
		if boss && !admin {
			continue
		}
		var page bytes.Buffer
		if err := pageTemplate.Execute(&page, map[string]any{"Config": c, "CSS": template.CSS(fmt.Sprintf(":root{--scale:%g}", c.Scale) + sheet + c.CSS), "Base": base, "Admin": boss, "TopUp": topUp, "Payout": payout,
			"Settings": map[string]any{"admin": boss, "api": api, "login": login, "currency": currency, "fee": fee, "credit": credit, "lang": c.Lang, "texts": texts, "notify": c.Notify, "files": c.Files, "me": c.Me, "addresses": c.Addresses, "khqr": c.KHQR, "need_khqr": c.NeedKHQR, "id_check": c.IDCheck, "read_id": c.ReadID, "shop": c.ShopURL, "qr": c.ShopQR, "products": c.Products, "product": c.ProductURL, "stock": c.StockAPI, "checks": c.ChecksURL}}); err != nil {
			return fmt.Errorf("seller-ui: %w", err)
		}
		router.GET(c.Prefix+path, func(g *gin.Context) { g.Data(http.StatusOK, "text/html; charset=utf-8", page.Bytes()) })
	}
	script, err := web.ReadFile("web/sell.js")
	if err != nil {
		return fmt.Errorf("seller-ui: %w", err)
	}
	router.GET(c.Prefix+"/web/sell.js", func(g *gin.Context) {
		g.Header("Cache-Control", "no-cache")
		g.Header("X-Content-Type-Options", "nosniff")
		g.Data(http.StatusOK, "text/javascript; charset=utf-8", script)
	})
	return nil
}
