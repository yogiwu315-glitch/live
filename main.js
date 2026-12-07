const {
  Plugin,
  ItemView,
  MarkdownView,
  Notice,
  PluginSettingTab,
  Setting,
  normalizePath,
  TFile,
  FuzzySuggestModal,
  getFrontMatterInfo,
  parseYaml,
} = require("obsidian");
const CAL = "sidebar-diary-calendar",
  EMPTY = "sidebar-diary-empty";
const pad = (n) => String(n).padStart(2, "0");
const key = (d) =>
  [d.getFullYear(), pad(d.getMonth() + 1), pad(d.getDate())].join("-");
function dateOf(name) {
  const m = name.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?!\d)/);
  if (!m) return;
  const s = m[1] + "-" + pad(m[2]) + "-" + pad(m[3]);
  if (key(new Date(s + "T12:00:00")) === s) return s;
}
function button(el, text, action) {
  const b = el.createEl("button", { text });
  b.onclick = action;
  return b;
}
class DocumentPicker extends FuzzySuggestModal {
  constructor(app, files, choose) {
    super(app);
    this.files = files;
    this.choose = choose;
    this.setPlaceholder("选择要打开的关联文档");
  }
  getItems() {
    return this.files;
  }
  getItemText(file) {
    return file.path.slice(0, -3);
  }
  onChooseItem(file) {
    this.choose(file);
  }
}
class Calendar extends ItemView {
  getViewType() {
    return CAL;
  }
  getDisplayText() {
    return "live";
  }
  getIcon() {
    return "calendar-days";
  }
}
class Blank extends ItemView {
  getViewType() {
    return EMPTY;
  }
  getDisplayText() {
    return "写日记";
  }
  getIcon() {
    return "notebook-pen";
  }
}
class Options extends PluginSettingTab {
  display() {
    const p = this.plugin,
      e = this.containerEl;
    e.empty();
    let folder = p.opts.folder;
    new Setting(e)
      .setName("库内日记文件夹")
      .setDesc("更改后从新位置读取，已有日记留在原处。")
      .addText((t) => t.setValue(folder).onChange((v) => (folder = v)))
      .addButton((b) =>
        b.setButtonText("应用").onClick(() => {
          if (
            !folder.trim() ||
            folder
              .split(/[\\/]/)
              .some((x) => !x.trim() || /^[.]|[<>:"|?*]|[. ]$/.test(x))
          )
            return new Notice("请输入有效的库内相对路径");
          p.opts.folder = normalizePath(folder.trim());
          p.saveData(p.opts);
          p.select(p.day);
        }),
      );
  }
}
module.exports = class Diary extends Plugin {
  async onload() {
    this.opts = { folder: "日记", follow: true, ...(await this.loadData()) };
    this.day = key(new Date());
    this.month = this.day.slice(0, 7);
    this.queue = Promise.resolve();
    this.registerView(CAL, (l) => new Calendar(l));
    this.registerView(EMPTY, (l) => new Blank(l));
    this.addSettingTab(new Options(this.app, this));
    const w = this.app.workspace;
    const show = () => this.run(() => this.setup(true));
    this.addCommand({ id: "show", name: "打开", callback: show });
    this.addRibbonIcon("notebook-pen", "live", show);
    w.onLayoutReady(() => this.run(() => this.setup(false)));
    this.registerEvent(w.on("active-leaf-change", (l) => this.follow(l)));
    this.registerEvent(w.on("file-open", () => this.follow(w.activeLeaf)));
    for (const event of ["create", "delete", "rename"])
      this.registerEvent(this.app.vault.on(event, () => this.draw()));
  }
  run(fn) {
    this.queue = this.queue
      .then(() => (this.dead ? undefined : fn()))
      .catch((e) => {
        console.error(e);
        new Notice("日记操作失败：" + e.message);
      });
    return this.queue;
  }
  onunload() {
    this.dead = true;
    this.bottom?.view.containerEl.removeClass("sd-writing");
  }
  inside(f) {
    return f.path.startsWith(this.opts.folder + "/");
  }
  source(l) {
    const w = this.app.workspace;
    if (!l || l.getRoot() !== w.rootSplit) return;
    const f = l.view.file;
    if (f?.extension === "md" && !this.inside(f)) return dateOf(f.basename);
  }
  follow(l) {
    if (!this.ready || !this.opts.follow) return;
    const d = this.source(l);
    if (d && d !== this.day) this.select(d);
  }
  async setup(reveal) {
    const w = this.app.workspace;
    const current = this.source(w.activeLeaf);
    this.top = w.getLeavesOfType(CAL)[0] || w.getRightLeaf(true);
    if (!this.top) throw Error("无法打开右侧栏");
    if (this.top.view.getViewType() !== CAL)
      await this.top.setViewState({ type: CAL, active: false });
    await w.revealLeaf(this.top);
    if (reveal || w.rightSplit.collapsed) w.rightSplit.expand();
    this.bottom =
      w.getLeavesOfType(EMPTY)[0] ||
      w
        .getLeavesOfType("markdown")
        .find(
          (l) =>
            l.getRoot() === w.rightSplit &&
            this.inside({ path: l.getViewState().state?.file || "" }),
        );
    this.ready = true;
    this.select((this.opts.follow && current) || this.day);
  }
  select(d) {
    if (d !== this.day) this.linkedDay = null;
    this.day = d;
    this.month = d.slice(0, 7);
    this.draw();
    return this.run(() => this.open(d, false));
  }
  path(d) {
    return this.opts.folder + "/" + d + ".md";
  }
  async open(d, create) {
    if (d !== this.day) return;
    const { workspace: w, vault: v } = this.app;
    if (!w.getLeavesOfType(CAL).includes(this.top)) return;
    const path = this.path(d);
    let f = v.getAbstractFileByPath(path);
    if (!f && create) {
      if (!v.getAbstractFileByPath(this.opts.folder))
        await v.createFolder(this.opts.folder);
      f = await v.create(path, "");
    }
    let l = this.bottom;
    if (
      !l ||
      (!w.getLeavesOfType(EMPTY).includes(l) &&
        !(
          w.getLeavesOfType("markdown").includes(l) &&
          this.inside({ path: l.getViewState().state?.file || "" })
        ))
    )
      l = this.bottom = w.createLeafBySplit(this.top, "horizontal", false);
    if (l.view instanceof MarkdownView) await l.view.save();
    if (d !== this.day) return;
    if (!f) {
      await l.setViewState({ type: EMPTY, active: false });
      const e = l.view.contentEl;
      e.empty();
      e.addClass("sd-empty");
      const start = button(e, "", () =>
        this.run(async () => {
          const view = await this.open(d, true);
          if (view && this.day === d) {
            w.setActiveLeaf(l, { focus: true });
            view.editor.focus();
          }
        }),
      );
      start.setAttribute("aria-label", "开始写日记");
    } else {
      if (!(f instanceof TFile)) throw Error("日记路径被文件夹占用");
      if (l.view.file !== f || l.view.getMode?.() !== "source")
        await l.setViewState({
          type: "markdown",
          state: { file: path, mode: "source", source: false },
          active: false,
          pinned: true,
        });
      if (l.isDeferred) await l.loadIfDeferred();
      l.setPinned(true);
      if (l.view.file !== f) throw Error("请重新打开右侧日记");
      l.view.containerEl.addClass("sd-writing");
      return l.view;
    }
  }
  draw() {
    if (!this.top || this.top.view.getViewType() !== CAL) return;
    const e = this.top.view.contentEl;
    if (!e) return;
    e.empty();
    e.addClass("sd-panel");
    const row = () => e.createDiv("sd-row");
    const [y, m] = this.month.split("-").map(Number);
    const shift = (n) => {
      this.month = key(new Date(y, m - 1 + n, 1)).slice(0, 7);
      this.draw();
    };
    const h = row();
    h.createEl("strong", { text: y + " 年 " + m + " 月" });
    button(h, "‹", () => shift(-1)).title = "上个月";
    button(h, "今天", () => this.select(key(new Date())));
    button(h, "›", () => shift(1)).title = "下个月";
    const g = e.createDiv("sd-grid");
    for (const text of "一二三四五六日") g.createSpan({ text });
    for (let i = (new Date(y, m - 1, 1).getDay() + 6) % 7; i; i--)
      g.createSpan();
    for (let i = 1; i <= new Date(y, m, 0).getDate(); i++) {
      const d = this.month + "-" + pad(i),
        b = button(g, String(i), () => this.select(d));
      b.title = d;
      if (this.app.vault.getAbstractFileByPath(this.path(d)))
        b.addClass("written");
      if (d === this.day) b.addClass("selected");
      if (d === key(new Date())) b.addClass("today");
    }
    const options = e.createDiv("sd-options");
    const label = options.createEl("label"),
      check = label.createEl("input", { type: "checkbox" });
    check.checked = this.opts.follow;
    label.createSpan({ text: "跟随文档日期" });
    check.onchange = () => {
      this.opts.follow = check.checked;
      this.saveData(this.opts);
      this.follow(this.app.workspace.activeLeaf);
    };
    const action = options.createEl("label");
    const link = action.createEl("input", { type: "checkbox" });
    action.createSpan({ text: "关联当天文档" });
    const jump = button(options, "跳转", () => {
      const d = this.day;
      this.run(() => this.jump(d));
    });
    jump.addClass("sd-jump");
    jump.title = "在中间打开已关联的文档";
    action.title =
      "勾选后关联当前日期的文档。取消不会删除链接，重新勾选可补充新增文档。";
    link.checked = this.linkedDay === this.day;
    link.disabled = this.linking === this.day;
    link.onchange = () => {
      this.linkedDay = null;
      if (!link.checked) return;
      const d = this.day;
      this.linking = d;
      link.disabled = true;
      this.run(async () => {
        try {
          if ((await this.link(d)) && this.day === d) this.linkedDay = d;
        } finally {
          if (this.linking === d) this.linking = null;
          this.draw();
        }
      });
    };
  }
  async jump(d) {
    const { vault, workspace: w } = this.app;
    const file = vault.getAbstractFileByPath(this.path(d));
    if (!(file instanceof TFile)) return new Notice("请先勾选「关联当天文档」");
    const s = await vault.read(file);
    if (this.day !== d) return;
    const info = getFrontMatterInfo(s);
    const refs = new Set();
    if (info.exists) {
      const values = parseYaml(info.frontmatter)?.["同日文档"] ?? [];
      for (const value of [].concat(values)) {
        for (const path of this.linkedPaths(String(value), file))
          refs.add(path);
      }
    }
    // Older versions stored same-day links in the body.
    for (const path of this.linkedPaths(s.slice(info.contentStart), file)) {
      if (dateOf(path.split("/").pop()) === d) refs.add(path);
    }
    const files = [...refs]
      .map((path) => vault.getAbstractFileByPath(path))
      .filter(
        (f) => f instanceof TFile && f.extension === "md" && !this.inside(f),
      );
    if (!files.length)
      return new Notice("没有可打开的关联文档，请勾选「关联当天文档」");
    const open = async (target) => {
      if (this.day !== d) return;
      let leaf = w
        .getLeavesOfType("markdown")
        .find(
          (l) =>
            l.getRoot() === w.rootSplit &&
            l.getViewState().state?.file === target.path,
        );
      if (!leaf) {
        leaf = w.getLeaf("tab");
        await leaf.openFile(target);
      }
      await w.revealLeaf(leaf);
      w.setActiveLeaf(leaf, { focus: true });
    };
    if (files.length === 1) return open(files[0]);
    new DocumentPicker(this.app, files, (f) => this.run(() => open(f))).open();
  }
  linkedPaths(s, file) {
    const linked = new Set();
    for (const m of s.matchAll(
      /\[\[([^\]|#]+)(?:[|#][^\]]*)?\]\]|\[[^\]]*\]\(([^)]+)\)/g,
    )) {
      let target = m[1] || m[2].replace(/^<|>$/g, "").split("#")[0];
      if (!m[1])
        try {
          target = decodeURIComponent(target);
        } catch {}
      const f = this.app.metadataCache.getFirstLinkpathDest(target, file.path);
      if (f) linked.add(f.path);
    }
    return linked;
  }
  async link(d) {
    const { vault } = this.app;
    const files = vault
      .getMarkdownFiles()
      .filter((f) => !this.inside(f) && dateOf(f.basename) === d);
    if (!files.length) {
      new Notice("没有找到同日文档");
      return false;
    }
    const view = await this.open(d, true);
    if (!view || this.day !== d || view.file?.path !== this.path(d)) return;
    const file = view.file;
    const linked = this.linkedPaths(view.editor.getValue(), file);
    const links = files
      .filter((f) => !linked.has(f.path))
      .map((f) => "[[" + f.path.slice(0, -3) + "]]");
    if (!links.length) {
      new Notice("同日文档均已关联");
      return true;
    }
    await view.save();
    await this.app.fileManager.processFrontMatter(file, (props) => {
      const old = props["同日文档"] ?? [];
      props["同日文档"] = [...new Set([...[].concat(old), ...links])];
    });
    new Notice("已关联 " + links.length + " 篇文档");
    return true;
  }
};
module.exports.dateOf = dateOf;

