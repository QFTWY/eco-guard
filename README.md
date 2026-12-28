# ECO Guard · 嘉立创 EDA 工程改版审计

#嘉立创EDA AI生态热身赛

把一条改版需求变成能逐项核对的记录。模型提议修改，执行器读取真实工程、预览受影响的引脚和物料，经确认后只改独立副本。保存后关闭并重新打开，再按预期状态核对两侧网表、严格检查和导出文件。

**为什么需要重开？** 在嘉立创 EDA 4.1.128 的实测中，一次性修改制造商型号和供应商料号后，R7 的制造商型号已变，供应商料号却为空。分两步写、立即回读、重开并核查导出 BOM 后，R7 的新料号为 `C25900`。[写入对照](evidence/sku-regression.json) · [完整改版记录](evidence/material.json) · [目标验收表](docs/acceptance.md)

## 快速复现

1. 安装 [Node.js](https://nodejs.org/) 20 或以上和[嘉立创 EDA 专业版桌面客户端](https://lceda.cn/page/download)。本次验证为 Windows、Node 24.15.0、JLCEDA Pro 4.1.128.eafc08c8。启动过客户端并完成初始设置。命令行需能找到 lceda-pro，或设置 LCEDA_BIN 为可执行文件绝对路径。版本门槛为 4.1.118，实际接口缺失会停止。
2. 获取本仓库，进入含 eco.mjs 的根目录。执行器只使用 Node 内置模块，无需 npm install。示例默认无头运行，可追加 --gui 查看自建副本窗口。运行结束自动关闭自建会话。
3. 在 PowerShell 执行以下命令。首次演示需要能访问 GitHub。fetch 下载 [EasyEDA 公开的四层徽章工程](https://github.com/easyeda/using-easyeda-cli-to-design-pcb-with-ai/tree/84560a02a06ae3804fc7fb548f816f890463e947/board/rev3-4layer) 五个设计文件，校验整个目录指纹。若已离线备好相同版本，改用 demo --project "样板目录/prompt-badge-4layer.eprj3"。

```powershell
node --test
node eco.mjs doctor
node eco.mjs fetch
node eco.mjs demo
node eco.mjs demo --fixture rename
```

每次显示新的 RUN 和 REPORT 路径。打开 report.html 查看本次结果。演示既不读取 evidence 下的历史结果，也不需要模型凭据。默认演示仅对哈希锁定的公开样板运行固定回归用例，不接受外部变更参数。模型接入测试见下文。

## 真实测试案例

以下命令从仓库根目录运行。最后三条使用 fetch 已下载的原始样板。

| 案例 | 命令 | 预期结果 |
|---|---|---|
| 同封装电阻实例改料 | `node eco.mjs demo` | R7 从 10kΩ / C25744 改为 4.7kΩ / C25900。关闭并重开，两侧器件、两侧网表与 BOM 料号一致。VERIFIED，制造 HOLD |
| 位号变更 | `node eco.mjs demo --fixture rename` | R7 改成 R107，保留 C25744、坐标与连线。VERIFIED，制造 HOLD |
| 占用位号 | `node eco.mjs preview --project runs/badge/prompt-badge-4layer.eprj3 --intent examples/duplicate.json` | DESIGNATOR_TAKEN，退出 2，未调用 apply |
| 封装不兼容 | `node eco.mjs preview --project runs/badge/prompt-badge-4layer.eprj3 --intent examples/conflict.json` | FOOTPRINT_CONFLICT，退出 2，未调用 apply |
| 人工审核前预览 | `node eco.mjs preview --project runs/badge/prompt-badge-4layer.eprj3 --intent examples/material.json` | PREVIEW，列出 3V3、NRST、同网对象及物料差异，输出审批摘要 |

原始样板有 294 个原理图位号、295 个 PCB 位号。U6 是仅 PCB 出现的二维码对象。原生严格检查有 2 组原理图警告和 1 组 PCB 网表问题。项目不会删除 U6 或代替工程师消除基线问题。改料保留原库绑定，坐标表 Device 仍为旧库名。必须复核采购、贴装映射和复位电路功能。

## AI Agent 与模型实测

将整个项目文件夹作为 `eco-guard` 技能目录，保留 [SKILL.md](SKILL.md)、agents、lib、schema、examples 和根目录执行器。Codex 可把文件夹放入个人 skills 目录后重新加载，或在本项目中明确指向 SKILL.md。示例提示词见 [固定用例](examples/cases.json)。宿主只输出 JSON 提案，不接触写回函数。

本版已实测 **1 家厂商**，OpenAI，通过已登录的 Codex CLI 0.177.4 调用 `gpt-6.3-astra`。模型名称来自本机宿主日志。5 条逐条测试和 5 条同组批处理均通过，仅计一次。模型回复、参数、耗时、宿主报告的 token 在 [逐条记录](evidence/model-single.json) 和 [批量记录](evidence/model-batch.json)。订阅宿主没有给出逐次账单，cost 为 null。最初规格不完整时模型拒绝换料，保留[首轮记录](evidence/initial-refusal.json)。模型输出曾实际进入[预览](evidence/model-preview.json)和[写后复验](evidence/model-apply.json)。

```powershell
codex --version
codex login status
node eco.mjs bench
node eco.mjs bench --driver batch
node eco.mjs propose --text "把 R7 改为未占用的 R107，保留网络和位置。"
```

bench 逐条调用，可能需数分钟，batch 一次提交五条。均使用登录账户额度。预期按顺序为 material、reject、reject、rename、reject，且所有位号与料号匹配。propose 在新目录输出 intent.json 和 response.json。Windows 默认识别 npm 全局安装的 Codex，可用 CODEX_JS 指向其 bin/codex.js。模型会随账户变化，可设 ECO_MODEL 选择有权限的版本。支持可配置的 HTTPS Chat Completions 端点，详见[模型与证据](docs/models.md)。

## 操作自己的工程

先保存工程并给它一个单独目录。复制范围包括同目录子文件，排除 .git、.svn 和 node_modules。不要把凭据、其他工程或报告目录放在源目录内。程序拒绝目录联接或符号链接。源工程不会被打开。为避免污染证据，请把要继续编辑的 candidate 另复制出去。

```powershell
node eco.mjs inventory --project "D:/boards/A/A.eprj3"
node eco.mjs preview --project "D:/boards/A/A.eprj3" --intent "D:/plans/intent.json"
```

审核 report.html 里的变更、同网对象、风险和基线。仅在本人同意本次计划后，将下面的 PREVIEW_DIR 和 HASH 换成该次输出。审批摘要绑定源文件指纹、工程名、版本、基线和计划，不能鉴别身份。摘要失效时重新预览。不要把模型输出直接传给 --approve。

```powershell
node eco.mjs apply --project "D:/boards/A/A.eprj3" --run "PREVIEW_DIR" --approve HASH
node eco.mjs verify --run "APPLY_DIR"
node eco.mjs restore --run "APPLY_DIR" --dest "D:/boards/A-restored"
```

- `before/` 为改前目录，`candidate/` 为工作副本。失败时检查报告，不使用失败副本。恢复只写入不存在的新目录。
- `baseline/` 和 `reopened/` 含原生快照、两侧网表、检查明细，写入流程另有 BOM.csv、PickAndPlace.csv、Gerber.zip 和 files.json。两张表在当前客户端是 UTF-16LE 制表符文本。
- `events.jsonl` 记录时序，`report.json` 和 `report.html` 为本次报告。manifest.json 用于事后完整性检查，未签名，请另存哈希。更改报告也会使 verify 失败。
- 成功执行退出 0，业务拒绝退出 2，执行或复验失败退出 1。自动化部署另读 status 和 release。VERIFIED 只说明本次受检差异匹配。HOLD 禁止制造，MANUAL_REVIEW 待人工复核。无自动下单路径。

## 适用边界

支持单原理图、单 PCB 的位号变更和同页同封装两脚贴片电阻物料属性更新。其他场景优先 inventory。跨板、不同封装、无可靠引脚证据、缺料号或位号歧义不自动改。静态辅助比较可运行 `node eco.mjs compare --spec examples/pins.json` 和 `node eco.mjs compare --spec examples/pins-conflict.json`。前者仅 REVIEW，后者拒绝。二者为教学数据，不计入真实工程数。

本工具核对受检器件、网表、位置、规则结果及导出表。原理图检查使用 SCH_Drc，PCB 检查使用 PCB_Drc。Gerber 校验覆盖压缩包、可识别图层及文件摘要，不证明铜箔几何等价。暂不提供全库换型、实时库存、固件和电路仿真保证。更多说明见[验收表](docs/acceptance.md)与[视频简介](docs/video.md)。
