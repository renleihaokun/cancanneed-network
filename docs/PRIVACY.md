# Privacy

This project is a network diagnostics page. It does not use accounts, cookies, or persistent storage for visitor network data.

## Data processed when the page loads

- Cloudflare processes the connection metadata used by the Worker, including the connecting IP, location fields, carrier/ASN fields, Cloudflare colo, and transport RTT.
- The browser requests `https://ipv4.icanhazip.com` to display the visitor's public IPv4 address when available.
- The browser requests `https://ipv6.icanhazip.com` to display the visitor's public IPv6 address when available.
- When an IPv4 address is available, the browser requests `https://ipapi.co/<ipv4>/json/` to display an external API location.
- Ping checks send HEAD requests to the listed public targets and the local `/api/ping` endpoint.
- The download test requests `/api/speed/download`, which proxies the Cloudflare speed test endpoint.
- AI analysis sends the submitted network fields to the configured Zhipu/GLM `GLM-4-Flash-250414` free-model endpoint through the Worker.

## What is not stored

- The project does not write visitor IP addresses to a database.
- The project does not use KV, D1, R2, or cookies for visitor network data.
- Dynamic API responses are marked `no-store`.
- The random background image is loaded from `https://elaina.haokun.me`; that host receives the browser request.

## Third-party services

The page relies on Cloudflare, Zhipu/GLM `GLM-4-Flash-250414`, icanhazip, ipapi.co, and `elaina.haokun.me`. Their own privacy policies and retention rules apply. If you deploy this project for a different audience, review those providers and update this document before launch.

## Operator checklist

- Keep `ZHIPU_API_KEY` in Cloudflare secrets, never in source or logs.
- Do not add analytics or third-party scripts without updating the CSP and this document.
- Do not change the domains or third-party endpoints without updating README, CSP, tests, and this notice.
