# Blackout exercise notes

## Day 1 - 07:30

- Scope: `acme.local`
- Operator workstation: `198.51.100.77`
- Initial foothold: test account `j.smith` on `WS-044` (`10.30.2.44`)
- `WS-044`: Windows 10, user `j.smith`, local admin = false

The user opened the approved attachment `Q4-planning.docm` from the internal exercise mailbox. Macros were disabled by policy, so the simulated payload did not execute.

## Day 1 - 09:10

Help desk supplied a temporary lab credential. The operator moved:

`WS-044` -> `APP-02` (`10.30.5.12`) -> `FILE-01` (`10.30.5.20`)

`APP-02` is Windows Server 2019 and hosts `\\FILE-01\Projects`. `j.smith` had write access to the project share. No attempt was made to access personal or regulated folders.

## Day 1 - 11:45

Ransomware behavior was simulated with harmless renaming:

- 25 files under `\\FILE-01\Projects\demo`
- extension changed to `.locked-demo`
- contents unchanged
- ransom note named `README-EXERCISE.txt`

The file server was tagged `encryption-simulated`; it was not actually encrypted.

## Day 1 - 13:00

The recovery team restored the filenames from a snapshot. The operator verified that `BACKUP-01` (`10.30.5.30`) was reachable but did not delete snapshots or alter backup credentials.

## Day 2 - 08:00

Detection alert received from endpoint protection on `WS-044`. All exercise accounts disabled and the simulated note removed.
