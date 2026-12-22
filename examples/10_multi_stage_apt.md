# Ember Lantern - campaign chronology

## 03 Sep, 06:50

Initial access came from a targeted document sent to `r.chen@example.org`. The document referenced a real conference and pointed to `conference-materials.example` (`203.0.113.31`). `r.chen` opened it on `LT-RC01` (`10.110.6.21`, Windows 11). The document was a harmless simulator and generated only a campaign marker.

## 03 Sep, 07:12

`LT-RC01` -> `WS-JUMP-02` (`10.110.8.12`) through the approved remote support channel. `r.chen` had standard-user rights. `WS-JUMP-02` is Windows Server 2022 and is tagged `admin-session=available` only for the lab.

## 03 Sep, 08:05

The operator used the lab's pre-created `redteam-admin` account to query `AD-LAB-01` (`10.110.8.5`). The query returned group membership for `backup-operators` and `helpdesk-tier2`. No password database or ticket material was requested.

## 03 Sep, 09:30

Lateral movement path:

`LT-RC01` -> `WS-JUMP-02` -> `FILE-LAB-01` (`10.110.9.20`) -> `BACKUP-LAB-01` (`10.110.9.30`)

`FILE-LAB-01` contains synthetic customer records under `\\FILE-LAB-01\DemoData`. A canary record was read and marked `accessed-by-exercise`.

## 03 Sep, 10:10

The team staged `canary-export.json` (12 KB) on `WS-JUMP-02`, then attempted transfer to `198.51.100.44` via the proxy. The proxy blocked the destination. `canary-export.json` was deleted.

## 03 Sep, 11:00

Persistence simulation: scheduled task `Lantern-Lab-Check` created on `WS-JUMP-02`, configured to run a local status script every hour. EDR detected it within two minutes. Task removed.

## 03 Sep, 12:00

SOC response isolated `LT-RC01` and `WS-JUMP-02`. All lab accounts revoked, indicators blocked, and synthetic data verified intact.

Timeline changes:

- 06:50 add `campaign=ember-lantern` to `LT-RC01`
- 08:05 add `directory-query=performed` to `AD-LAB-01`
- 10:10 add `exfiltration=blocked` to edge `WS-JUMP-02 -> 198.51.100.44`
- 11:00 add then remove `persistence=scheduled-task` on `WS-JUMP-02`
