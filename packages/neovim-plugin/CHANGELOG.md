# @brains/neovim-plugin

## 0.2.0-alpha.916

### Patch Changes

- [#1299](https://github.com/rizom-ai/brains/pull/1299) [`db7735f`](https://github.com/rizom-ai/brains/commit/db7735f58704c5b911775c6e31f5799203036fdf) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Link to an entry of a brain yours is connected with, from your editor: `[[@yeehaa.io/post/scale|Scale Without a Center]]`.

  - In Neovim, type `[[@` and completion offers the brains yours is connected with. Pick one and type a few words: completion offers that brain's entries, and picking one writes the link with its title. `gf` on such a link opens the entry's page in the browser, or says that its brain does not answer or shows no such entry.
  - In Obsidian, the same after `[[@`. Clicking such a link opens the entry's page in the browser, where Obsidian would otherwise make a new file of it.
  - In Studio's editor, a ⌘-click on such a link opens the entry's page in a new tab.
  - The page comes from what your brain last heard of a link you saved, or from asking that brain now. Only the words you type are sent to it.
  - The drive answers `.brain/brains` with the brains you may link to and `.brain/resolve?address=@brain/type/id` with an entry's title and page; `brain vault --json` passes both on as `brains` and `resolve` lines.

## 0.2.0-alpha.915

No changes in this release.

## 0.2.0-alpha.914

No changes in this release.

## 0.2.0-alpha.913

No changes in this release.

## 0.2.0-alpha.912

No changes in this release.

## 0.2.0-alpha.911

No changes in this release.

## 0.2.0-alpha.910

No changes in this release.

## 0.2.0-alpha.909

### Patch Changes

- [#1297](https://github.com/rizom-ai/brains/pull/1297) [`ad7eec6`](https://github.com/rizom-ai/brains/commit/ad7eec601ed0f88066c6fa6cc128b4ebf87b0753) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Search the brains yours is connected with, from your editor.

  - In Neovim, `:Brain search! tea ceremonies` searches your brain and every brain it is connected with. Their entries follow yours in the quickfix list, each marked with its brain (`@yeehaa.io  Tea Ceremonies`); Enter on one opens its page in the browser, or says it has none. `:Telescope rizom_brain search across=true` picks from the same.
  - A brain that does not answer within five seconds is named as not answering, and one past its limits as busy; your brain leaves a busy one alone until it takes searches again.
  - Only the words you typed leave your brain, never your notes. No AI model runs on either side.
  - Any brain may search yours: it finds your public, published entries, and your shared ones too when your brain trusts it, each as its title, the passage that matched and its page, never its text.
  - Your brain sets what being searched costs it: at most 60 searches an hour from any one brain (`a2a.searchesPerCallerPerHour`), and each counts against the daily allowance of public questions (`a2a.publicAsks`). Past either, a search is answered as busy.
  - `brain vault --json` takes `brains` on a `search` line (`all`, or a comma list of domains) and answers with what each brain found.

## 0.2.0-alpha.908

No changes in this release.

## 0.2.0-alpha.907

No changes in this release.

## 0.2.0-alpha.906

No changes in this release.

## 0.2.0-alpha.905

No changes in this release.

## 0.2.0-alpha.904

No changes in this release.

## 0.2.0-alpha.903

No changes in this release.

## 0.2.0-alpha.902

No changes in this release.

## 0.2.0-alpha.901

No changes in this release.

## 0.2.0-alpha.900

No changes in this release.

## 0.2.0-alpha.899

No changes in this release.

## 0.2.0-alpha.898

No changes in this release.

## 0.2.0-alpha.897

No changes in this release.

## 0.2.0-alpha.896

No changes in this release.

## 0.2.0-alpha.895

No changes in this release.

## 0.2.0-alpha.894

No changes in this release.

## 0.2.0-alpha.893

No changes in this release.

## 0.2.0-alpha.892

No changes in this release.

## 0.2.0-alpha.891

No changes in this release.

## 0.2.0-alpha.890

No changes in this release.

## 0.2.0-alpha.889

No changes in this release.

## 0.2.0-alpha.888

No changes in this release.

## 0.2.0-alpha.887

No changes in this release.

## 0.2.0-alpha.886

No changes in this release.

## 0.2.0-alpha.885

No changes in this release.

## 0.2.0-alpha.884

No changes in this release.

## 0.2.0-alpha.883

No changes in this release.

## 0.2.0-alpha.882

No changes in this release.

## 0.2.0-alpha.881

No changes in this release.

## 0.2.0-alpha.880

No changes in this release.

## 0.2.0-alpha.879

No changes in this release.

## 0.2.0-alpha.878

No changes in this release.

## 0.2.0-alpha.877

No changes in this release.

## 0.2.0-alpha.876

No changes in this release.

## 0.2.0-alpha.875

No changes in this release.

## 0.2.0-alpha.874

No changes in this release.

## 0.2.0-alpha.873

No changes in this release.

## 0.2.0-alpha.872

No changes in this release.

## 0.2.0-alpha.871

No changes in this release.

## 0.2.0-alpha.870

No changes in this release.

## 0.2.0-alpha.869

No changes in this release.

## 0.2.0-alpha.868

No changes in this release.

## 0.2.0-alpha.867

No changes in this release.

## 0.2.0-alpha.866

No changes in this release.

## 0.2.0-alpha.865

No changes in this release.

## 0.2.0-alpha.864

No changes in this release.

## 0.2.0-alpha.863

No changes in this release.

## 0.2.0-alpha.862

No changes in this release.

## 0.2.0-alpha.861

No changes in this release.

## 0.2.0-alpha.860

No changes in this release.

## 0.2.0-alpha.859

No changes in this release.

## 0.2.0-alpha.858

No changes in this release.

## 0.2.0-alpha.857

No changes in this release.

## 0.2.0-alpha.856

No changes in this release.

## 0.2.0-alpha.855

No changes in this release.

## 0.2.0-alpha.854

No changes in this release.

## 0.2.0-alpha.853

No changes in this release.

## 0.2.0-alpha.852

No changes in this release.

## 0.2.0-alpha.851

No changes in this release.

## 0.2.0-alpha.850

No changes in this release.

## 0.2.0-alpha.849

No changes in this release.

## 0.2.0-alpha.848

No changes in this release.

## 0.2.0-alpha.847

No changes in this release.

## 0.2.0-alpha.846

No changes in this release.

## 0.2.0-alpha.845

No changes in this release.

## 0.2.0-alpha.844

No changes in this release.

## 0.2.0-alpha.843

No changes in this release.

## 0.2.0-alpha.842

No changes in this release.

## 0.2.0-alpha.841

No changes in this release.

## 0.2.0-alpha.840

No changes in this release.

## 0.2.0-alpha.839

No changes in this release.

## 0.2.0-alpha.838

No changes in this release.

## 0.2.0-alpha.837

No changes in this release.

## 0.2.0-alpha.836

No changes in this release.

## 0.2.0-alpha.835

No changes in this release.

## 0.2.0-alpha.834

No changes in this release.

## 0.2.0-alpha.833

No changes in this release.

## 0.2.0-alpha.832

No changes in this release.

## 0.2.0-alpha.831

No changes in this release.

## 0.2.0-alpha.830

No changes in this release.

## 0.2.0-alpha.829

No changes in this release.

## 0.2.0-alpha.828

No changes in this release.

## 0.2.0-alpha.827

No changes in this release.

## 0.2.0-alpha.826

No changes in this release.

## 0.2.0-alpha.825

No changes in this release.

## 0.2.0-alpha.824

No changes in this release.

## 0.2.0-alpha.823

No changes in this release.

## 0.2.0-alpha.822

No changes in this release.

## 0.2.0-alpha.821

No changes in this release.

## 0.2.0-alpha.820

No changes in this release.

## 0.2.0-alpha.819

No changes in this release.

## 0.2.0-alpha.818

No changes in this release.

## 0.2.0-alpha.817

No changes in this release.

## 0.2.0-alpha.816

No changes in this release.

## 0.2.0-alpha.815

No changes in this release.
