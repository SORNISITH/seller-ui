package sellerui

import (
	"encoding/json"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
)

func TestPages(t *testing.T) {
	gin.SetMode(gin.TestMode)
	mount := func(c Config, admin bool) (*gin.Engine, error) {
		r := gin.New()
		return r, New(c).Mount(r.Group("/x"), "/api/sellers", "/login", "USD", 300, 500, true, true, admin)
	}
	r, err := mount(Config{Title: "<b>Sok", Lang: "km", Header: "<i>My bar</i>", Files: "/api/files", ShopURL: "/s/", Provinces: Cambodia, Texts: map[string]string{"Search": "</script>"}}, true)
	if err != nil {
		t.Fatal(err)
	}
	for path, want := range map[string]string{"/x/sell": `id="cover_shot"`, "/x/sell/admin": `id="income"`, "/x/sell/web/sell.js": "fetch("} {
		w := httptest.NewRecorder()
		r.ServeHTTP(w, httptest.NewRequest("GET", path, nil))
		if body := w.Body.String(); w.Code != 200 || !strings.Contains(body, want) || strings.Contains(body, "<b>Sok") || strings.Contains(body, `"</script>`) {
			t.Error(path, w.Code, body[:min(len(body), 300)])
		}
	}
	r, _ = mount(Config{}, false)
	w := httptest.NewRecorder()
	if r.ServeHTTP(w, httptest.NewRequest("GET", "/x/sell/admin", nil)); w.Code != 404 {
		t.Error("a page for the owner without its routes")
	}
	r, _ = mount(Config{Products: "/api/shop/mine", ProductURL: "/shop#/admin/p/", StockAPI: "/api/shop/admin", Files: "/api/files"}, false)
	w = httptest.NewRecorder()
	if r.ServeHTTP(w, httptest.NewRequest("GET", "/x/sell", nil)); !strings.Contains(w.Body.String(), `id="goods"`) {
		t.Error("no view of the own shop")
	}
	for _, part := range []string{`id="tabs"`, `id="stock"`, `data-photo="cover"`, `data-photo="image"`} {
		if !strings.Contains(w.Body.String(), part) {
			t.Error("the own shop has no ", part)
		}
	}
	for _, wrong := range []Config{{Products: "/x"}, {Theme: "pink"}, {Scale: 9}, {Lang: "xx"}} {
		if _, err := mount(wrong, true); err == nil {
			t.Error("accepted: ", wrong)
		}
	}
}

func TestLanguages(t *testing.T) {
	texts := map[string]map[string]string{}
	for _, lang := range []string{"km", "vi", "zh"} {
		source, err := web.ReadFile("web/" + lang + ".json")
		if err != nil {
			t.Fatal(err)
		}
		var all map[string]string
		if err := json.Unmarshal(source, &all); err != nil {
			t.Fatal(err)
		}
		texts[lang] = all
	}
	for key := range texts["km"] {
		if texts["vi"][key] == "" || texts["zh"][key] == "" {
			t.Errorf("%q is not in every language", key)
		}
	}
}
