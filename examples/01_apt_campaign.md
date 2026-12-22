# Operation Northstar

## Monday 08:15

The engagement began with a spear-phishing message sent to `alice.martin@example.org` from `hr-benefits.example.net`. The link redirected to `https://portal-benefits.example.net/login`, which was a cloned benefits portal. Alice entered her username but did not complete MFA. The phishing domain resolved to `203.0.113.44`.

`alice.martin` uses `LAPTOP-AM-22`, a Windows 11 laptop at `10.20.4.17`. The laptop is connected to `CORP-WIFI` and belongs to the Finance department.

## Monday 10:40

The captured session was used against `vpn.example.org` at `198.51.100.12`. MFA was challenged and the exercise stopped before bypassing it. A separate valid test account, `svc-reporting`, was authorized for the lab and connected through the VPN.

VPN -> `10.20.8.10` (internal jump host)

## Monday 13:05

From `10.20.8.10`, the operator discovered `FS-01` (`10.20.8.21`, Windows Server 2019) and `AD-01` (`10.20.8.5`, Windows Server 2022, domain controller). `svc-reporting` had read access to `\\FS-01\Finance` but no administrative rights.

## Tuesday 09:20

The red team obtained explicit approval to demonstrate credential exposure using a benign in-memory simulator on `FS-01`. The simulator produced a test hash for `svc-backup`; no real password was collected. `svc-backup` was marked as a domain administrator in the lab directory.

`FS-01` -> `AD-01` (directory query)

## Tuesday 15:30

The operator authenticated to `AD-01` with the authorized lab account and created no persistence. A canary file was placed in `\\FS-01\Finance\redteam-canary.txt`, then removed. Blue team detected the VPN login and disabled `svc-reporting`.

## Wednesday 11:00

Cleanup complete. Phishing domain, VPN session, canary file, and simulator artifacts removed. No production data was copied.
