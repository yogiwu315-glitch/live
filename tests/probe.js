const { Plugin } = require("obsidian");
module.exports = class extends Plugin {
  onload() {
    this.app.workspace.onLayoutReady(() =>
      setTimeout(async () => {
        const a = this.app,
          w = a.workspace,
          v = a.vault,
          log = [],
          wait = () => new Promise((r) => setTimeout(r, 400));
        try {
          const p = a.plugins.plugins["sidebar-diary"];
          p.opts.follow = true;
          const l = w.getLeaf("tab");
          await l.openFile(v.getAbstractFileByPath("2026-9-15 A.md"));
          w.setActiveLeaf(l);
          await wait();
          await p.queue;
          log.push(
            p.day,
            p.bottom?.view.getViewType(),
            p.top?.view.contentEl.innerText,
          );
          if (p.day !== "2026-09-15") throw Error("follow");
          await p.open(p.day, true);
          p.bottom.view.editor.setValue("保留正文");
          await p.link(p.day);
          await wait();
          await p.link(p.day);
          await wait();
          await p.select("2026-09-16");
          await p.select("2026-09-15");
          const s = p.bottom.view.editor.getValue();
          log.push(s, l.view.file.path);
          await wait();
          const refs = a.metadataCache.resolvedLinks[p.bottom.view.file.path];
          const visible = [
            ...p.bottom.view.containerEl.querySelectorAll(
              ".inline-title,.metadata-container",
            ),
          ].filter((e) => e.getClientRects().length);
          log.push(
            refs,
            visible.map((e) => e.className),
          );
          if (
            Object.keys(refs || {}).length !== 2 ||
            visible.length ||
            !s.includes("同日文档")
          )
            throw Error("hidden links");
          if (
            !s.includes("保留正文") ||
            s.split("[[").length !== 3 ||
            l.view.file.path !== "2026-9-15 A.md"
          )
            throw Error("links or navigation");
          const diary = p.bottom.view.file;
          const jump = async () => {
            w.setActiveLeaf(p.bottom);
            p.top.view.contentEl.querySelector(".sd-jump").click();
            await p.queue;
            await wait();
          };
          await jump();
          for (
            let i = 0;
            i < 10 && !document.querySelector(".prompt .suggestion-item");
            i++
          )
            await wait();
          const items = [...document.querySelectorAll(".suggestion-item")];
          const choice = items.find((e) =>
            e.textContent.includes("2026-09-15 B"),
          );
          log.push(
            items.map((e) => e.textContent),
            document.querySelector(".prompt")?.innerText,
            document.querySelector(".notice-container")?.innerText,
          );
          if (!choice || items.length !== 2) throw Error("picker");
          choice.click();
          await wait();
          await p.queue;
          if (
            w.activeLeaf.getRoot() !== w.rootSplit ||
            w.activeLeaf.view.file?.path !== "2026-09-15 B.md" ||
            p.bottom.view.file !== diary
          )
            throw Error("multi jump");
          await a.fileManager.processFrontMatter(
            diary,
            (x) => (x["同日文档"] = ["[[2026-9-15 A]]"]),
          );
          await wait();
          await jump();
          if (
            w.activeLeaf.getRoot() !== w.rootSplit ||
            w.activeLeaf.view.file?.path !== "2026-9-15 A.md" ||
            p.bottom.view.file !== diary
          )
            throw Error("single jump");
          log.push("jump PASS");
          p.opts.follow = false;
          await p.select("2026-09-16");
          await l.openFile(v.getAbstractFileByPath("2026-09-15 B.md"));
          await wait();
          if (p.day !== "2026-09-16" || v.getAbstractFileByPath(p.path(p.day)))
            throw Error("toggle");
          log.push("PASS");
        } catch (e) {
          log.push(e.stack);
        }
        await v.adapter.write("result.txt", JSON.stringify(log));
      }, 1500),
    );
  }
};

