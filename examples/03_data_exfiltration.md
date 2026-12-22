# Data movement assessment

Short notes, 14 May:

08:02 - `analyst02` logged into `VDI-17` (`10.44.7.17`), Windows 11.

08:19 - Found `\\NAS-01\Research` (`10.44.7.50`). Share contains `project-orchid`, owner `research`, classification `confidential`.

08:31 - `analyst02` -> `NAS-01`: read-only listing. No files opened yet.

09:05 - Approved sample: 3 synthetic CSV files, total 18 MB. Archive `orchid-sample.zip` created on `VDI-17`; password is held by the exercise controller, not recorded here.

09:22 - `VDI-17` -> `198.51.100.90` over HTTPS via `egress-proxy.example.org` (`10.44.1.8`). Destination is the red-team collection server. Transfer limited to the synthetic archive.

09:30 - DLP alert fired. Upload stopped. `orchid-sample.zip` deleted from `VDI-17` and collection server.

11:00 - Review found no access to payroll, customer records, or source code. `analyst02` account remains enabled because this was a monitored test account.

Facts that changed:

- At 08:19, `NAS-01` became `research-share=discovered`.
- At 09:22, the HTTPS edge was `collection-channel=active`.
- At 09:30, remove `collection-channel=active`; add `transfer=blocked`.
