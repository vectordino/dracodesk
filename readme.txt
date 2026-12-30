=== DracoDesk - Customer Dashboard, Registration, Wishlist & Tickets for WooCommerce ===
Contributors: vectordino
Tags: woocommerce, dashboard, wishlist, tickets, registration
Requires at least: 6.2
Tested up to: 7.2
Stable tag: 1.0.5
Requires PHP: 7.4
License: GPLv2 or later
License URI: https://www.gnu.org/licenses/gpl-2.0.html

Customer dashboard and registration form for WooCommerce with multiple templates, orders, coupons, tickets, wishlist, reports, and SMTP email.

== Description ==

DracoDesk adds a complete customer portal to WordPress and WooCommerce. Customers can register, sign in, manage their profile, track orders, use coupons, open support tickets, save products to a wishlist (favorites), and request account deletion from one responsive dashboard. One shortcode powers both views: visitors see the registration form, and signed-in customers see their dashboard.

Store owners get a practical admin area for customer profiles, order management, coupon creation, support tickets, reports and statistics, data synchronization, and template selection. The free plugin is fully usable; the optional DracoDesk Pro Add-on adds advanced tools.

= Free features =

* Front-end registration and login with ready-made templates, plus free dashboard, password reset email, and wishlist button templates.
* `[dracodesk_customer_dashboard]` shortcode: the same page shows the registration form to signed-out visitors and the customer dashboard to signed-in customers.
* Customer dashboard tabs: Orders, Support, Coupons, Profile, and Wishlist (favorites).
* Coupons: unlimited coupons with percentage or fixed discounts, minimum order, free shipping, maximum uses, start and end dates, single-use or multi-use codes, category restrictions, audience targeting (all customers, logged-in members, hidden, or specific customers), and coupon statistics (total discounts, active coupons, and usage count).
* Support tickets, plus a public contact and complaint form shortcode.
* Wishlist (favorites) button and customer wishlist tab.
* Customer management with profiles showing contact details, registration date, total spend, order count, and the last 5 orders.
* Order management with standard WooCommerce order statuses and two extra tracking stages (Shipped and Out for delivery) that are separate from WooCommerce statuses.
* Reports and statistics: total sales, net profit, order count, average order value, a sales and profit chart with period comparison, top products, top customers, top categories, and date filters. Net profit uses DracoDesk's optional Cost price field in the product editor. Enter it for each simple product and for each variation of a variable product.
* Email delivery over SMTP.
* Security: rate limiting, progressive lockout, simple and medium password policies (medium is the default), reCAPTCHA v2, automatic temporary account locks for repeated failed sign-ins, automatic temporary IP blocks for failed sign-ins or excessive registrations, manual permanent account bans, and implicit or explicit legal consent.
* Password reset codes: choose numeric, letters-only, or letters-and-numbers codes, with a length from 4 to 8 characters.
* Name field controls: show or hide, required or optional, and naming style.
* Data sync for existing customers and orders.
* Account deletion requests with a 14-day grace period (supports GDPR erasure requests).
* Admin controls to show, hide, and reorder the customer dashboard tabs.
* HPOS and legacy WooCommerce order storage support.

= DracoDesk Pro Add-on =

The optional DracoDesk Pro Add-on is a separate package and adds:

* Loyalty points and rewards with points-to-coupon redemption.
* Google Sign-In for one-click registration and login.
* Gmail API email delivery for improved deliverability.
* PDF and CSV exports for reports and statistics.
* Customer notes.
* Temporary account bans with a duration, manual IP bans, and site-wide bans.
* Phone field with country-aware validation as an additional registration field (email remains required), reCAPTCHA v3, and strong and custom password policies.
* Built-in live chat that keeps one continuous conversation with each customer.
* Additional premium templates for registration, dashboard, password reset emails, and the wishlist button.
* Customer growth analytics and low-stock alerts.

== Installation ==

1. In WordPress, go to **Plugins > Add New > Upload Plugin**, choose the DracoDesk ZIP file, and click **Install Now**. For manual installation, upload the `dracodesk` folder to `/wp-content/plugins/`.
2. Activate the plugin through the **Plugins** screen in WordPress.
3. Open **DracoDesk > Settings** and review the tabs: **Interface & Appearance** for templates, language, and dashboard tabs; **Authentication & Security** for sign-in and registration options; **Support System** for tickets and the contact form; and **Email Delivery** for optional SMTP delivery of password reset and other site emails.
4. If you already have customers or orders, run the built-in data sync from the admin settings to link existing WordPress users and WooCommerce orders.
5. Create a page and add the `[dracodesk_customer_dashboard]` shortcode. The same page shows the registration form to signed-out visitors and the customer dashboard to signed-in customers.
6. Optionally add `[dracodesk_favorite_button]` to product pages, or choose an automatic button placement from the settings, and add `[dracodesk_support_form]` to a support or complaint page. The support form is public and does not require the customer to be signed in.

WooCommerce is optional, but orders, coupons, reports and statistics, and the wishlist require it.

== Source Code ==

The unminified source for the compiled runtime assets in `assets/dist` is included in this plugin package under `frontend/` and is also publicly available in the project's source repository:

* Bundled source in this package: `frontend/src/` contains the TypeScript/React source for the admin app, customer app, forms, templates, and shared modules; `frontend/package.json`, `frontend/package-lock.json`, `frontend/vite.config.ts`, `frontend/tailwind.config.cjs`, `frontend/postcss.config.cjs`, `frontend/tsconfig.json`, `frontend/tsconfig.node.json`, `frontend/admin.html`, and `frontend/customer.html` contain the build configuration and entry HTML. `node_modules` is not included in the package.
* Source repository: https://github.com/vectordino/dracodesk
* `assets/dist/.vite/manifest.json` maps each built entry and lazy chunk under `assets/dist/assets/` back to its source entry.

To rebuild the assets:

1. `cd frontend`
2. `npm ci`
3. `npm run build`

The build writes the compiled files back to `assets/dist`. No minifier or source transformation is applied by the plugin author beyond Vite's standard production bundling.

== Frequently Asked Questions ==

= Is DracoDesk free? =
Yes. The free plugin includes the customer portal, registration, coupons, support tickets, wishlist, customer and order management, reports and statistics, SMTP email, data sync, account deletion requests, and security tools including rate limiting, progressive lockout, reCAPTCHA v2, and manual permanent account bans. The DracoDesk Pro Add-on is a separate optional package.

= What is included in the DracoDesk Pro Add-on? =
Loyalty points and rewards; Google Sign-In; Gmail API delivery; customer notes; temporary account bans with a chosen duration; manual IP and site-wide bans; the phone field with country-aware validation as an additional registration field (email remains required); reCAPTCHA v3; strong and custom password policies; built-in live chat with one continuous conversation per customer; additional premium templates for registration, dashboard, password reset emails, and the wishlist button; customer growth analytics; low-stock alerts; and PDF/CSV exports.

= Does the free version limit coupons? =
No. Coupons are fully free and unlimited. You can create and activate as many coupons as you need; no Pro license is required and there is no cap on active coupons.

= Which coupon options are free? =
All coupon options are free: percentage or fixed discounts, minimum order, free shipping, maximum uses, start and end dates, single-use or multi-use, category restrictions, and audience targeting (all customers, logged-in members, hidden, or specific customers).

= Which reports and statistics are free? =
The free version includes total sales, net profit, order count, average order value, the sales and profit chart with period comparison, top products (by units or revenue), top customers, top categories (by units or revenue), and date filters. Customer growth trends, low-stock alerts, and PDF/CSV exports are Pro features.

= How is net profit calculated? =
Net profit is net sales after tax and shipping minus the product cost. Enter the cost in DracoDesk's Cost price field in the product editor: once for a simple product, and separately for each variation of a variable product. If no cost is entered, net profit reflects net sales without product cost.

= Are templates included in the free version? =
Yes. The free version includes ready-made registration and login templates, dashboard templates, password reset email templates, and wishlist button styles. The Pro Add-on adds more premium templates for each of these areas.

= Is loyalty free? =
No. Loyalty points, rewards, and points-to-coupon redemption are Pro features.

= Is Google Sign-In free? =
No. It is a Pro feature. The free version uses email-based registration and login.

= Is email delivery free? =
Yes, SMTP is free. Gmail API delivery for improved deliverability is Pro.

= Which bans are free? =
Free: manual permanent account bans, automatic temporary account locks from repeated failed sign-ins, and automatic temporary IP blocks that stop authentication attempts without blocking normal site browsing. Pro: temporary account bans with a chosen duration, manual IP bans (temporary or permanent), and site-wide bans.

= Are customer notes free? =
No. Notes are Pro. The free version includes customer profiles with contact details, registration date, total spend, order count, and the last 5 orders.

= Is the phone field free? =
No. The phone field with country-aware validation is Pro. Email remains required; the phone field can be added as optional or required alongside the email address. Phone-only registration is not available.

= Which reCAPTCHA versions are supported? =
reCAPTCHA v2 (checkbox) is free. reCAPTCHA v3 (invisible) is Pro.

= What are the password reset code options? =
Free: numeric (digits only), letters only, or letters and numbers, with a length from 4 to 8 characters. The type and length are configurable in Authentication & Security settings.

= What password policies are available? =
Free: simple (6+ characters) and medium (8+ with letters and numbers; medium is the default). Pro: strong (10+ with upper/lowercase, numbers, and symbols) and custom rules.

= Can I hide or reorder the customer dashboard tabs? =
Yes, free from the admin settings. This controls the tabs customers see in their dashboard; it does not change the admin menu.

= Can I configure the name field? =
Yes, free. Show or hide it, make it required or optional, and choose full name, first and last name, or first, father, and last name.

= Does DracoDesk require WooCommerce? =
WooCommerce is optional. Registration, login, profile, and support tickets work without it. Orders, coupons, reports and statistics, and the wishlist (which saves WooCommerce products) require WooCommerce. WooCommerce 7.1 or later is required for those features; DracoDesk is tested with WooCommerce up to 11.3.

= Is it compatible with HPOS and block themes? =
Yes. DracoDesk supports HPOS and legacy order storage. The customer dashboard is a shortcode, so it works in classic themes and block-based pages.

= How do I import existing data? =
Run the built-in data sync from the admin settings to link existing WordPress users and WooCommerce orders.

= Can the registration form and dashboard share one page? =
Yes. Add `[dracodesk_customer_dashboard]` to a page. Signed-out visitors see the registration form; signed-in customers see their dashboard on the same page.

= Which shortcodes are available? =
`[dracodesk_customer_dashboard]` for the portal page, `[dracodesk_favorite_button]` for product pages, and `[dracodesk_support_form]` for a public support or complaint page.

= Does it support multiple languages, including Arabic? =
Yes. DracoDesk supports Arabic and RTL layouts, and ships with 8 interface languages: Arabic, English, French, Spanish, German, Portuguese (Brazil), Russian, and Hindi. The settings can follow the WordPress locale or force one language for the admin and customer interfaces.

= Can customers delete their accounts? =
Yes. Customers can request deletion from their profile. A 14-day grace period applies; signing in during that period lets them cancel the request. After the grace period, their customer data is permanently deleted. This supports GDPR erasure requests.

= Where can I get the DracoDesk Pro Add-on? =
The DracoDesk Pro Add-on is distributed separately from the free plugin. The official DracoDesk website is not publicly launched yet; download and licensing details will be published there when it opens.

= Does DracoDesk create WordPress user accounts? =
Yes. Front-end registration creates a standard WordPress user with the WooCommerce "customer" role (or "subscriber" when WooCommerce is not active) so the customer can sign in and manage their account. Sign-in sets the normal WordPress authentication cookie only after the customer's credentials, account status, rate limits, and optional reCAPTCHA check pass. Account deletion removes the linked WordPress user only after the request is confirmed and the 14-day grace period ends; privileged accounts are never deleted by that flow. The plugin never elevates a customer to an administrative role.

== Changelog ==

= 1.0.5 =

* Moved paid manual temporary customer bans and manual IP bans (engine, REST routes, and admin UI) fully to the DracoDesk Pro add-on; the free plugin keeps permanent account bans, automatic temporary protection, ban display, and unbanning.
* Moved the Vellum template live-chat tab to the DracoDesk Pro add-on; the free plugin keeps only the unread badge and the injection slot.
* Moved the loyalty internal-coupon WooCommerce integration to the DracoDesk Pro add-on; the free coupon system is unchanged.
* Removed stale unused feature remnants so the paid module registry matches the shipped Pro modules.
* Bundled the unminified frontend source under `frontend/` in the plugin package and documented it in the Source Code section.

= 1.0.4 =

* General improvements and bug fixes.

= 1.0.3 =

* Security: fixed REST permission callbacks so locked modules never turn a denial into a granted permission; authentication/security settings now require the authentication settings permission; ticket replies, status changes, and deletions honor ticket assignment.
* Compatibility: deferred template registry translation until `init`, removing the early-translation notice on activation, admin, and front-end loads.
* Password reset codes are now fully free: numeric, letters-only, and letters-and-numbers codes, with configurable lengths from 4 to 8 characters.
* Hardened inline CSS/JavaScript output and converted SQL `IN` lists to prepared placeholders.
* Documentation: added account creation/authentication/deletion explanations, plain-text Terms & Privacy disclosures, and public source-code/build instructions.

= 1.0.2 =

* General improvements and bug fixes.

= 1.0.1 =

* General improvements and bug fixes.

= 1.0.0 =

* First public release.
* Free customer portal with Orders, Support, Coupons, Profile, and Wishlist tabs.
* Front-end registration and login with free templates.
* `[dracodesk_customer_dashboard]` shortcode for the registration form and customer dashboard.
* Coupons are fully free and unlimited: percentage or fixed discounts, minimum order, free shipping, maximum uses, start and end dates, single-use or multi-use modes, category restrictions, customer assignment, and audience targeting (all customers, logged-in members, hidden, or specific customers). No active-coupon cap and no license-based deactivation.
* Coupon statistics (total discounts, active coupons, and usage count) are free. PDF and CSV exports of reports and statistics are part of the DracoDesk Pro Add-on.
* Support tickets, plus a public contact and complaint form shortcode.
* Wishlist (favorites) button and customer wishlist tab.
* Customer and order management, including customer profiles, the last 5 orders, standard WooCommerce order statuses, and two extra tracking stages (Shipped and Out for delivery).
* Reports and statistics.
* SMTP email delivery.
* Data sync for existing customers and orders, processed in resumable batches.
* Account deletion requests with a 14-day grace period.
* Security: rate limiting, progressive lockout, simple and medium password policies (medium is the default), reCAPTCHA v2, automatic temporary account locks for repeated failed sign-ins, automatic temporary IP blocks for failed sign-ins or excessive registrations, manual permanent account bans, and implicit legal consent.
* Password reset by a 6-digit numeric code.
* Name field controls: show or hide, required or optional, and naming style.
* Admin controls to show, hide, and reorder the customer dashboard tabs.
* Performance: indexed customer queries, WooCommerce lookup tables for reports when available, server-side order search, and resumable batch sync.
* HPOS and legacy order storage are both supported.

== External services ==

DracoDesk bundles its fonts and demo preview images locally; the plugin does not contact Google Fonts or third-party image CDNs.

* Google reCAPTCHA v2: the store owner enters their own reCAPTCHA keys in the DracoDesk settings. When it is enabled, the visitor's browser and the plugin send the reCAPTCHA token and IP address to Google for verification (`https://www.google.com/recaptcha/api/siteverify`). Google's Terms of Service: https://policies.google.com/terms — Privacy Policy: https://policies.google.com/privacy.
* SMTP: the store owner enters the SMTP host, port, username, and password of their own mail server. The plugin connects directly to that server to send the store's email. No mail data is sent to the plugin author.
* The free plugin does not send telemetry, usage data, or customer data to the plugin author.

The optional DracoDesk Pro Add-on is a separate package, is not included in this plugin, and is not required. When installed and configured, it contacts the DracoDesk Pro license server to activate or validate the license (license key, site domain, and an installation identifier) and Google for Google Sign-In and Gmail API delivery (Google Terms: https://policies.google.com/terms — Google Privacy: https://policies.google.com/privacy). It does not send customer data, order data, usage data, or other store content to the license server.

The official DracoDesk website is not publicly launched yet, so its Terms and Privacy pages are not linked here. Plain-text copies of the website Terms & Conditions and Privacy Policy are included with this package at `legal/terms.txt` and `legal/privacy.txt`. Official URLs will be added when the website opens.

== Credits ==

Bundled fonts, under the SIL Open Font License 1.1: Cairo, Space Grotesk, JetBrains Mono, and Fraunces. Full license texts are included in `assets/fonts/LICENSES.txt`.

Demo preview photos: Unsplash (https://unsplash.com/license), bundled locally. Source photo IDs are listed in `assets/previews/CREDITS.txt`.

Icons: Lucide (ISC). Country flags: country-flag-icons (MIT).

== License ==

DracoDesk is free software licensed under the GNU General Public License v2.0 or later.

The plugin name and logo are not part of the GPL grant; they may not be used to imply endorsement or affiliation.
