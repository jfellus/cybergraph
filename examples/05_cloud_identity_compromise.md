# Cloud identity red-team notes

## 2026-06-03 08:00 UTC

Test tenant: `contoso-lab.onmicrosoft.com`.

`devops.bot` is a service principal used by `pipeline-runner`. It has the `Reader` role on subscription `sub-lab-42`. `pipeline-runner` runs on `BUILD-03` (`10.70.4.13`, Ubuntu 22.04).

## 08:25 UTC

The operator found a deliberately exposed environment variable in the test pipeline. The value identified `devops.bot`, but secret retrieval was disabled and no credential value was copied.

`BUILD-03` -> `login.microsoftonline.com` (cloud authentication)

## 08:40 UTC

Using an approved temporary token, the operator enumerated:

- resource group `rg-app-lab`
- storage account `storchidlab`
- key vault `kv-lab`

The service principal could read resource metadata but could not read Key Vault secrets. `kv-lab` was tagged `access=denied`.

## 09:15 UTC

A least-privilege finding was demonstrated by requesting `Contributor` through the lab approval workflow. Approval was denied. No role assignment was changed.

## 10:00 UTC

Token revoked. Pipeline variable removed. Audit log shows one successful metadata query and one denied secret read. No persistence, mailbox access, or production subscription access.
