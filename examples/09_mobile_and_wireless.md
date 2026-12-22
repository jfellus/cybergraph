# Wireless and mobile assessment

## 07:45

The exercise team brought a rogue access point named `CorpGuest-Setup` near the west lobby. It used BSSID `02:00:00:00:10:01` and uplinked through `TEST-NET-01` (`192.0.2.10`). It was not connected to the corporate LAN.

## 08:05

`PHONE-22` (Android 14, employee test device) detected the stronger signal but did not associate because certificate validation failed. The device stayed on the legitimate SSID `CorpSecure`, gateway `10.100.0.1`.

## 08:20

An SMS simulation was sent to `+1-202-555-0147`, the number assigned to the test user `nora.kim`. It linked to `mfa-training.example` (`203.0.113.210`) and requested a one-time code. Nora reported the message; no code was entered.

## 08:40

The mobile-device-management console showed `PHONE-22` as compliant, encrypted, and enrolled. The test URL was blocked. The rogue access point was powered off.

Relations:

`PHONE-22` -managed-by-> `MDM-LAB`

`PHONE-22` -rejects-> `CorpGuest-Setup`

`nora.kim` -receives-> `mfa-training.example`
