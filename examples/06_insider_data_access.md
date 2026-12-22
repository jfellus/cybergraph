# Insider-threat tabletop with technical validation

Friday

- 08:10, employee `contractor-17` signs in to `ENG-WS-12` (`10.80.2.12`), Windows 10.
- 08:18, account accesses `\\ENG-NAS\Designs` (`10.80.2.40`).
- 08:19, directory `prototype-2026` is listed; classification is `restricted`.
- 08:22, read request is denied by the file server. The user is not a member of `design-readers`.
- 08:25, USB device `USB-TRAIN-04` is inserted. Endpoint policy blocks write access.
- 08:31, browser visits `fileshare-training.example` (`198.51.100.60`) but upload control is disabled.

Arrow notation:

`contractor-17` -uses-> `ENG-WS-12`

`ENG-WS-12` -connects-> `ENG-NAS`

`ENG-WS-12` -blocked-upload-> `USB-TRAIN-04`

At 09:00 the account was suspended by the SOC after the USB and restricted-share alerts. No restricted file was read, copied, or transmitted. The exercise validates that the denied events are retained in the timeline rather than inferred as successful access.
