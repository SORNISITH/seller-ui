# seller-ui: Pages for seller-api

**[Example](https://sornisith.github.io/example/seller-ui)**

Two pages for `seller-api`. A seller opens a shop, sets bank account and delivery prices, and sees the balance. You open or block shops, set fees and add money.

![Own shop](screenshot.png)

## Configuration

```go
sellerapi.Config{UI: sellerui.New(sellerui.Config{Prefix: "/sell", Title: "Sok Market", Provinces: sellerui.Cambodia})}
```

### Config

| Field | Type | Default |
| --- | --- | --- |
| `Prefix` | `string` | `"/sell"` |
| `Title` `HomeURL` | `string` | `"Shops"`, `"/"` |
| `ProductsURL` `OrdersURL` | `string` | none; links for a seller |
| `Products` `ProductURL` | `string` | none; `"/api/shop/mine"`, `"/shop#/admin/p/"`: the page starts with the shop as buyers see it, products come before the application; needs `sellerapi.Config{Drafts: true}` |
| `StockAPI` | `string` | none; `"/api/shop/admin"` of `product-api`: button "Add stock" on products that are sold out |
| `ChecksURL` | `string` | none; `"/profile/checks"`: ID documents of a shop, for the owner |
| `Notify` | `string` | none; `"/api/notify"`: new orders on Telegram with `notify-api` |
| `Header` | `template.HTML` | none; `storefrontui.Header(config)`: your own bar with logo and links |
| `Files` | `string` | none; `"/api/files"`: logo and cover of the shop |
| `Me` `Addresses` | `string` | none; `"/api/users/me"`, `"/api/addresses"`: a new shop starts with name, phone and address of the user |
| `KHQR` | `string` | none; `"/api/shop/khqr"`: your route with `khqrapi.Read`, `POST` a picture gives `{"account", "name"}`, `GET /api/shop/khqr/ID.png` the picture of a saved one with `khqrapi.Picture` |
| `NeedKHQR` | `bool` | `false`; `true`: a shop is not saved without KHQR or ABA account, refuse it on your server too |
| `ShopURL` | `string` | none; `"/s/"`: link to the public page of the shop |
| `ShopQR` | `string` | none; `"/qr.svg"` of `storefront-ui`: button "QR code" next to the shop link, saved as PNG |
| `VerifyURL` | `string` | none; `"/profile#check"`: link "Verify my ID" |
| `IDCheck` | `string` | none; `"/api/members/check"` of `member-api`: the first step: the owner sends an ID document here, then the form of the shop opens |
| `ReadID` | `string` | none; `"/api/shop/id"`, your route with `idcard-api`: name and birthday of the card are filled in |
| `Provinces` | `[]string` | none = a text field; `sellerui.Cambodia` |
| `Theme` | `string` | `"auto"`, `"light"`, `"dark"` |
| `Scale` | `float64` | `1` |
| `CSS` | `string` | none |
| `Lang` | `string` | `"en"`, `"km"`, `"vi"`, `"zh"` |
| `Texts` | `map[string]string` | none; changes a text |

## Custom

```go
sellerui.Config{
	CSS:   ":root{--primary:#7a1f3d}",
	Texts: map[string]string{"Open my shop": "Start selling"}, // all texts: web/page.html, web/sell.js
}
```

## API

- `sellerui.New(config Config) *Module`
- `(m *Module) Mount(router gin.IRouter, api, login, currency string, fee, credit int64, topUp, payout, admin bool) error`: called by `seller-api`
- `sellerui.Cambodia`: 25 provinces

## Endpoints

| Method | Path | Returns |
| --- | --- | --- |
| `GET` | `/sell` | page of the seller |
| `GET` | `/sell/admin` | page of the owner, needs `sellerapi.Config{Admin}` |
| `GET` | `/sell/web/sell.js` | script |

## Many shops

`sellerapi.Config{Shops: 5, Drafts: true}`: the page shows all shops of the person and "Add a shop". `/sell?shop=ID` opens one, `/sell?add=1` the box "Add a shop", `?shop=ID` is added to requests of `Products` too: read it with `sellers.Current(c)`.

## Tabs

`GET {Products}?counts=1` returns `{"all": 12, "orders": 3}`: one tab for each key. Without this answer the page has no tabs.

| Key | Tab |
|---|---|
| `all` `new` `sold-out` `hidden` `refused` | products, numbers from `productapi.Parts` |
| `orders` `sold` `auctions` | orders, sold products, auctions |

`GET {Products}?tab=orders&cursor=` returns `{"items": [], "next": ""}`. Fields of an item:

- product: `id` `name` `images` `price_cents` `stock` `hidden` `check` `reason` `sold`
- order or auction: `id` `name` `images` `price_cents` `url` `badge` `kind` (`ok`, `warn`, `bad`) `created`

## Theme

Colors, font, gap, corners, borders and shadows come from [theme-ui](https://github.com/SORNISITH/theme-ui). Without it: the default look, light or dark.

```go
themeui.New(themeui.Config{Router: router, Theme: themeui.Nord}).Init() // all UI modules
sellerui.Config{CSS: themeui.Dracula.CSS()}    // only this one
```
