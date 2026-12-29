# @rizom/site-rizom-work

The site package of `rizom.work`, the site of Rizom B.V. for hubs and teams. Its one page tells Rizom Work's offer in chapters beside its drawing: the opening, the science of a team's memory, the problem, hubs, teams, public bodies, partners and contact. Each chapter's words live in the brain as `site-content/home/<chapter>.md` and start from the copy this package ships. It builds on `createRizomSite` and the shared chrome of `@rizom/site-rizom-ai`.

## Use it

Install it in the brain's directory, beside `@rizom/brain`:

```sh
bun add @rizom/site-rizom-work @rizom/theme-rizom-ai
```

Then name it in `brain.yaml`, as the `rizom.work` brain does:

```yaml
brain: brain
bundleContract: capability-bundles-v1
bundles:
  - core
  - web
  - site
add:
  - site-content
  - notifications
  - contact
site:
  package: "@rizom/site-rizom-work"
  theme: "@rizom/theme-rizom-ai"
```

Peer dependencies: `@rizom/brain`, `react` and `react-dom`.

## License

AGPL-3.0-only. See [LICENSE](LICENSE).
