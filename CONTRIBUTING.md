# 参与开发

从一个可以复现的问题开始。提交问题时请附 Obsidian 版本、操作步骤、预期结果和实际表现。示例请使用虚构笔记。

## 本地验证

1. 在仓库根目录执行 `node --check main.js`。
2. 执行 `node tests/prepare.cjs`，它会在系统临时目录生成一个独立样例库，并输出路径。
3. 用 Obsidian 桌面版打开样例库，启用其中的 live 和 probe。probe 会写入样例数据，仅用于新生成的测试库。
4. 查看样例库的 `result.txt`。最后一项应为 `PASS`。测试覆盖日期跟随、保存、重复关联、反向链接、隐藏属性、单篇和多篇跳转。
5. 手动检查窄侧栏、中文输入和明暗主题。提交时注明已验证的环境及未覆盖项。

## 打包

更新 manifest.json、versions.json 和 CHANGELOG.md。执行 `python scripts/package.py` 生成 `dist/live.zip`。脚本只打包运行文件和许可证。

GitHub Release 可使用与 manifest 一致的版本号作为标签，附上 live.zip 和单独的 main.js、manifest.json、styles.css。请勿提交个人仓库、配置、缓存或测试运行记录。

