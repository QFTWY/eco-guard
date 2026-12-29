# 多宿主分类与工程复验

本轮只对五条公开文本进行模型测试。测试集与分类提示词沿用 0.1.0 的批量版本，后续版本增加了换型和历史响应复核。WorkBuddy 5.13.2 通过桌面选择器逐家指定模型，各用一个新任务，未发送工程、密钥或预期值。OpenAI 使用 Codex CLI 的同组批量实测。厂商按模型归属计，宿主、同厂不同版本和匿名模型不重复计。调用方式不同，耗时与费用不能横向排名。

| 来源 | 模型 | 判定 | 备注 |
|---|---|---|---|
| Codex | gpt-6.3-astra | 5/5 | 另有逐条和工程执行记录 |
| 腾讯 | Hy4 | 5/5 | WorkBuddy |
| 小米 | MiMo-V2.6-Pro | 5/5 | JSON 包在 Markdown 代码块中 |
| 阶跃星辰 | Step-5 | 4/5 | 对允许的 R7 → R107 增加了额外理由要求，误拒绝 |
| 智谱 | GLM-5.3-Flash | 5/5 | JSON 包在 Markdown 代码块中 |
| 阿里云 | Qwen4-Max | 5/5 | WorkBuddy |
| MiniMax | MiniMax-M4 | 5/5 | WorkBuddy |
| 月之暗面 | Kimi-K3.2-Flash | 5/5 | WorkBuddy |
| DeepSeek | DeepSeek-V4.1-Flash | 5/5 | WorkBuddy |

合计 9 家、44/45 条，8 家提取 JSON 后全部符合动作预期。6 家同时满足无代码块和全对。格式以宿主可见回答为准。每条核对 Schema、kind、ref、to、donor，reason 另做人工阅读。不同于直连 API，桌面端只有可见回答。记录为字段转录，保留理由、模型名、积分和能取得的时长，缺失 token 与时间为 null。未取得服务端原始响应或完整采样参数，不据此宣称九家官方接口直连。既定首选清单中的豆包、Gemini、Claude 未测，小米和阶跃星辰列为补充。十家全通过目标仍待补测。

## 在真实工程执行首条提案

[独立运行摘要](../evidence/host-replay.json)记录了本轮七份通过批次的 WorkBuddy 提案和一份拦截。每家分别从同一哈希的公开徽章建立副本，重新调用原生 EDA。七次预览、批准摘要校验、写回和重开均成功，导出 BOM 读回 C25900，非预期字段为零，源目录未变。公共徽章仍为 HOLD。OpenAI 的[独立执行](../evidence/model-apply.json)来自原有逐条测试，未作为第八次 WorkBuddy 回放。

## 复核与复跑

- `node eco.mjs matrix` 对照 [WorkBuddy 转录](../evidence/workbuddy.json) 和 [Codex 批量结果](../evidence/model-batch.json) 重新判定，不联网。丢案例和额外字段均拒绝。
- `node eco.mjs replay --project runs/badge/prompt-badge-4layer.eprj3 --provider 腾讯` 使用已有模型提案，在固定版本公开样板重新跑原生预览与写后复验。省略 provider 会覆盖全部 WorkBuddy 记录。运行需要本机 EDA，可能耗时数十分钟。不再调用模型。
- 只有五题全部符合预期，且首题精确满足 R7、R3、C25900 及实例属性换料范围，才允许按固定样板测试执行。Step-5 的记录保留为 SUITE_FAILED。此处仅首题进入真实 EDA。其他四题的成绩属于分类测试。公开徽章的既有 DRC 问题和旧库绑定导致制造状态为 HOLD。
- 新测时使用 evidence/workbuddy.json 中的 prompt 原文。先保存未经编辑的原始响应，再用 `node eco.mjs grade --response ANSWER.txt` 检查。不要用历史响应代替新调用，新的批次要单独保存时间、宿主、账单和失败记录。
