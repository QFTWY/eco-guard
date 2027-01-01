# ECO Guard · 嘉立创 EDA 工程改版审计

#嘉立创EDA AI生态热身赛

把一条改版需求变成能逐项核对的记录。模型提议修改，执行器读取真实工程、预览受影响的引脚和物料，经确认后只改独立副本。保存后关闭并重新打开，再按预期状态核对两侧网表、严格检查和导出文件。

**为什么需要重开？** 在嘉立创 EDA 4.1.128 的实测中，一次性修改制造商型号和供应商料号后，R7 的制造商型号已变，供应商料号却为空。分两步写、立即回读、重开并核查导出 BOM 后，R7 的新料号为 `C25900`。[写入对照](evidence/sku-regression.json) · [完整改版记录](evidence/material.json) · [目标验收表](docs/acceptance.md)

[下载 72 秒竖屏演示（MP4）](https://raw.githubusercontent.com/QFTWY/eco-guard/main/docs/demo.mp4) · [分段简介](docs/video.md) · [自动测试](https://github.com/QFTWY/eco-guard/actions)

**同样是 SOIC-8，换完主控，八个脚怎么全断了？** 视频从 Sense8 的换型故障讲起。00:20 放大看线头与新符号间的空隙，00:44 重开工程核对 BOM，01:00 查看按 Gerber 和贴片坐标制作的 3D 示意。对话与断点为复现，板卡尚未打样。

## 0.2.0 实测重点

- 自建 [Sense8 Rev B](docs/sense8.md)。U1 从 ATtiny45V 升级至 ATtiny85，J2 在两款四针 PH 连接器之间换型。两组分别重新绑定库器件、同步 PCB、重开、导出和恢复。[换型记录](evidence/sense8.json)
- 两组各核对 119 段走线、2 个过孔、14 个位号、46 根原理图短线。仅 U1 允许 8 根指定短线的引脚端改变。额外渲染 [MCU](evidence/mcu-layers.json) 和 [连接器](evidence/connector-layers.json) 导出的 8 个生产图层和 2 个钻孔文件。
- [模型横评](docs/workbuddy.md) 覆盖 10 家。按动作字段计分，9 家首次五题全对，Step-5 原题复测后通过。十份换料提案在十个独立工程副本中完成写回和复验。执行 `node eco.mjs audit` 离线核对回答、运行摘要和失败记录。

![从 Sense8 制造文件生成的板图](evidence/sense8.png)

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

本地套件另附独立的 Sense8 目录。将它和 eco-guard 并列放置，单独下载源码时须另备样板。样板原件与完整本地日志不放入公开源码。两个命令会各自建立副本并实际调用客户端。未获取样板时请先使用上面的公开徽章案例。

```powershell
node eco.mjs demo --fixture mcu
node eco.mjs demo --fixture connector
```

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

**10 家厂商首次合计 49/50，含一次独立重试为 54/55。** 第一次的 Step-5 误拒绝了未占用位号改名，整批拦截。两家需提取 Markdown 代码块，Gemini 网页仅展示 JSON 树，第二题理由误述封装。评分检查结构与动作字段，理由另外复核。

WorkBuddy 8 家、Codex 1 家、Gemini 网页 1 家。仅第一题换料提案进入真实 EDA，另四题按分类统计。[查看逐家成绩和复跑命令](docs/workbuddy.md)。网站及桌面宿主不提供全部采样参数、原始 API 报文和账单。豆包、Claude 未测，小米与阶跃星辰为补充厂商。

```powershell
node eco.mjs matrix --supplement
node eco.mjs audit
```

以上命令离线检查历史证据。要让其他模型参与测试，用 `node eco.mjs prompt` 获取五题，将新回答保存为 UTF-8 文本，运行 `node eco.mjs import --provider NAME --response ANSWER.txt`。整批合格才输出第一题的预览输入，后续按下方流程人工确认。

OpenAI 通过已登录的 Codex CLI 0.177.4 调用 `gpt-6.3-astra`。模型名称来自本机宿主日志。5 条逐条测试和 5 条同组批处理均通过，仅计一次。模型回复、参数、耗时、宿主报告的 token 在 [逐条记录](evidence/model-single.json) 和 [批量记录](evidence/model-batch.json)。订阅宿主没有给出逐次账单，cost 为 null。最初规格不完整时模型拒绝换料，保留[首轮记录](evidence/initial-refusal.json)。模型输出曾实际进入[预览](evidence/model-preview.json)和[写后复验](evidence/model-apply.json)。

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

除限定的 Sense8 换型外，支持单原理图、单 PCB 的位号变更和同页同封装两脚贴片电阻物料属性更新。其他场景优先 inventory。跨板、不同封装、无可靠引脚证据、缺料号或位号歧义不自动改。静态辅助比较可运行 `node eco.mjs compare --spec examples/pins.json` 和 `node eco.mjs compare --spec examples/pins-conflict.json`。前者仅 REVIEW，后者拒绝。二者为教学数据，不计入真实工程数。

本工具核对受检器件、网表、位置、规则结果及导出表。原理图检查使用 SCH_Drc，PCB 检查使用 PCB_Drc。Gerber 校验覆盖压缩包、可识别图层及文件摘要，不证明铜箔几何等价。暂不提供全库换型、实时库存、固件和电路仿真保证。更多说明见[验收表](docs/acceptance.md)与[视频简介](docs/video.md)。
