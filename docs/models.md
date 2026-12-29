# 多模型验收说明

参见[九家同组分类测试和复验方式](workbuddy.md)。桌面模型按宿主报告转录，计分与直连 API 能力分列。

## Codex 实测

OpenAI，经 Codex CLI，模型标识 gpt-6.3-astra。实测记录包括原始字符串、token 总数、请求内容和耗时。Codex 开销包括宿主上下文，不能当作裸 API 的计价。cost 为 null 表示宿主没有提供计价，不能按零成本宣传。首版正向需求未提供足够规格，模型谨慎拒绝。修订后的输入固定在 examples/cases.json，保留首轮输出。不能只凭模型四个字段相同就判定物理兼容，预览仍会读取工程。

## 复测

1. 固定 Git 版本和客户端版本。逐条用 node eco.mjs bench，批量用 node eco.mjs bench --driver batch。程序从输入数组中仅取 request 发给模型，expected 留在本地。
2. 查看 benchmark.json 中的 suite、pass 与每条 intent.reason。脚本验证结构和四个动作字段，人工核验拒绝原因是否具体。逐条的 1/intent.json 或批量的 case1.json 可传给 preview。上次逐条第 1 项已走完公开样板审批与重开复验。
3. 记录模型完整名称、平台、路径、版本、调用参数及原始输出。不同模式不混合计分。同一厂商跨平台只计一次，本次跨宿主比较使用每家相同的五题批量输入，逐条记录单列。成本来自厂商实际账单，不推算未知计价。

## 可选 API 路径

仅支持返回 choices[0].message.content 的非流式 HTTPS Chat Completions 兼容接口。使用当前进程环境变量 ECO_ENDPOINT（完整官方接口地址）、ECO_VENDOR（厂商）、ECO_MODEL（模型版本）、ECO_KEY（凭据管理器注入）。只向确认可信的接口发送测试文字。不要将密钥输入聊天、调试命令或提交到仓库。

```powershell
node eco.mjs bench --driver api
node eco.mjs propose --driver api --text "把 R7 改为尚未占用的 R107"
```

各家兼容端点、账号权限和参数要求需逐一验证。DeepSeek、通义、豆包、智谱、Kimi、MiniMax、混元、Gemini、Claude 等的直接 API 适配未逐家验收。专有协议尚未覆盖。
