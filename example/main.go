// Demo of seller-ui: go run ./example, then open http://127.0.0.1:8134
package main

import (
	_ "embed"
	"html/template"
	"log"
	"net/http"
	"sync"

	sellerui "github.com/SORNISITH/seller-ui"
	themeui "github.com/SORNISITH/theme-ui"
	"github.com/gin-gonic/gin"
)

//go:embed index.html
var pageText string

var page = template.Must(template.New("page").Parse(pageText))

// check [Private]: stops the demo on a setup error.
func check(err error) {
	if err != nil {
		log.Fatal(err)
	}
}

func main() {
	var mu sync.Mutex
	shop := gin.H{
		"id": "demo", "slug": "sok-tea", "name": "Sok Tea House", "phone": "012 345 678",
		"province": "Phnom Penh", "address": "Street 271", "status": "open", "fee": 300,
		"balance": 1200, "sells": true, "near_cents": 150, "far_cents": 250,
	}

	r := gin.New()
	check(themeui.New(themeui.Config{Router: r, Pick: func(c *gin.Context) themeui.Theme {
		name, _ := c.Cookie("theme")
		theme, _ := themeui.Find(name)
		return theme
	}}).Init())
	r.GET("/", func(c *gin.Context) {
		if name, set := c.GetQuery("theme"); set {
			if theme, ok := themeui.Find(name); ok {
				c.SetCookie("theme", theme.Name, 0, "/", "", false, true)
			} else {
				c.SetCookie("theme", "", -1, "/", "", false, true)
			}
			c.Redirect(http.StatusSeeOther, "/")
			return
		}
		name, _ := c.Cookie("theme")
		theme, _ := themeui.Find(name)
		c.Header("Content-Type", "text/html; charset=utf-8")
		if err := page.Execute(c.Writer, gin.H{"Themes": themeui.Themes, "Theme": theme}); err != nil {
			log.Print(err)
		}
	})

	api := r.Group("/api/sellers")
	api.GET("/me", func(c *gin.Context) {
		mu.Lock()
		defer mu.Unlock()
		c.JSON(http.StatusOK, shop)
	})
	api.PUT("/me", func(c *gin.Context) {
		var in map[string]any
		if err := c.ShouldBindJSON(&in); err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "invalid body"})
			return
		}
		mu.Lock()
		defer mu.Unlock()
		for k, v := range in {
			shop[k] = v
		}
		c.JSON(http.StatusOK, shop)
	})
	api.GET("/me/money", func(c *gin.Context) {
		c.JSON(http.StatusOK, []gin.H{{"kind": "topup", "cents": 1500, "note": "Initial balance"}, {"kind": "fee", "cents": -300, "note": "Order #1"}})
	})
	api.GET("/admin", func(c *gin.Context) {
		mu.Lock()
		defer mu.Unlock()
		c.JSON(http.StatusOK, gin.H{"shops": []gin.H{shop}, "income": 300})
	})
	api.GET("/admin/:id/money", func(c *gin.Context) {
		c.JSON(http.StatusOK, []gin.H{{"kind": "topup", "cents": 1500, "note": "Initial balance"}, {"kind": "fee", "cents": -300, "note": "Order #1"}})
	})

	check(sellerui.New(sellerui.Config{Prefix: "/sell", Provinces: sellerui.Cambodia}).Mount(r, "/api/sellers", "/login", "USD", 300, 500, false, false, true))
	check(r.Run("127.0.0.1:8134"))
}
