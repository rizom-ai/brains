---
id: A38
theme: Ownership and control
title: Self-hosted on their own infrastructure
canDo: Run the knowledge base and the application on infrastructure they control, on a small low-cost server
feature: One container (web and worker processes), Kamal deployment
packages:
  - "@brains/deploy-support"
bundles: [built-in]
docs: [docs/deployment-guide, guides/self-hosting]
maturity: Production
checkedAt: 0.2.0-alpha.1322 # TLS check review: a deploy installs the nightly backup also when a public address fails its TLS check, as a preview address on a subdomain does; this capability works as before. Nightly backup review: the nightly backup and the restore onto a new server now include the Matrix homeserver. Backup of a brain connected in Studio: a deploy no longer asks GitHub about a repository the owner connected; this capability works as before. Interrupted steps review: a move to a backup volume that was cut short after the brain started there is finished by the next run; this capability works as before. Overlapping writes review: a move to a backup volume that was cut short no longer leaves deploys locked; this capability works as before. The Deploy workflow can put the data on a backup volume and install nightly backups. Nightly backups respect regional bucket settings and report failed capture checks. The homeserver's backup now holds the files people sent and can be put back; this capability works as before.
---
