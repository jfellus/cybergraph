# Third-party update path review

### Week 1 / Monday

Vendor `Northwind Support` uses remote management host `RMM-01` (`172.16.12.8`) to administer `APP-PROD-03` (`172.16.20.33`). Trust is limited to TCP 443 and the vendor VPN. `APP-PROD-03` is Windows Server 2019.

### Week 1 / Tuesday 16:00

The vendor provided a signed test update `agent-6.2.1-lab.msi`. Its hash was recorded as `sha256:TRAINING-UPDATE-621`. The package created a service named `Northwind Agent Lab` only on `APP-PROD-03`.

`RMM-01` -> `APP-PROD-03` (software deployment)

The service ran as `LocalSystem`, had `update-test=true`, and was configured to start automatically. This was intentional persistence for the exercise, not a production change.

### Week 1 / Wednesday 09:00

EDR generated a new-service alert. The service was stopped and deleted. The test MSI and vendor VPN account were revoked.

### Week 1 / Thursday

Review found no deployment to `APP-PROD-01`, `APP-PROD-02`, or `DB-PROD-01`. The vendor trust relationship remains under review. Add tag `third-party-path=validated`; remove `persistence=present`.
