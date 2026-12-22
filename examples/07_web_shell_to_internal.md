# Web application foothold

## 22:14

External scanner at `203.0.113.121` identified `shop.example.org` (`198.51.100.41`) running Ubuntu 22.04 and nginx. The application is `catalog-api`, version `4.8.2`, behind reverse proxy `proxy-01` (`10.90.1.5`).

## 22:27

An authorized test request demonstrated an input-validation issue in `/search`. The response revealed the application identity `catalog`, but command execution was not attempted. The application container is `catalog-web-7f6d`, address `10.90.3.17`.

`203.0.113.121` -> `shop.example.org` (HTTP request)

## 22:41

A benign marker file `/tmp/redteam-marker` was created inside `catalog-web-7f6d` and immediately removed. The container could reach `DB-01` (`10.90.4.10`) on the application database port, but authentication was not performed.

## 23:05

Network segmentation test: container -> `AD-01` (`10.90.4.5`) was denied; container -> `DB-01` was allowed. This is a connectivity fact, not evidence of database access.

## 23:30

WAF rule enabled for the tested pattern. Marker removed, container redeployed, and the test source address blocked.
