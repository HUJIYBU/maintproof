<p align="center">
  <img src="assets/banner.svg" alt="MaintProof — 有证据的维护者简报，而不是虚荣指标" width="100%">
</p>

<p align="center">
  <a href="https://github.com/HUJIYBU/maintproof/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/HUJIYBU/maintproof/actions/workflows/ci.yml/badge.svg"></a>
  <img alt="Node.js 22+" src="https://img.shields.io/badge/node-%E2%89%A522-3c873a">
  <img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-1fa8a0">
  <img alt="零运行时依赖" src="https://img.shields.io/badge/runtime%20dependencies-0-22a6c7">
</p>

[English](README.md) · **简体中文**

# MaintProof

**把公开的 GitHub 历史，整理成一份诚实、有据可查的开源维护者证据简报。**

MaintProof 是一个零依赖的命令行工具，帮助开源维护者说明自己的项目为什么值得支持。它针对 OpenAI 的 [Codex for Open Source](https://developers.openai.com/community/codex-for-oss) 计划设计，也适用于其他资助、赞助或合作申请。

多数面板只回答“有多少 Star”。MaintProof 回答一个更有用的问题：**这个项目究竟能拿出哪些证据？缺什么？哪些内容必须由申请人自己补充？**

> [!IMPORTANT]
> MaintProof 是独立项目，**与 OpenAI 或 GitHub 没有关联，也未获其背书，不是官方工具**。生成的简报不是资格判定、评分或申请材料，也不会替你提交任何申请。

## 它解决什么问题

开源资助评审关注真实使用量、生态重要性和持续维护。单纯堆砌指标很难构成有力证据。MaintProof 会：

- **以可核实的事实为起点。** 每份简报记录证据快照时间，以及 90 天和 365 天统计窗口。
- **区分“信号”和“故事”。** Star、Fork 只作为背景信息；三项公开检查分别关注许可证、近期活动和可见的维护流程。
- **说明 API 证明不了什么。** 真实采用、生态角色和写权限始终标为“申请人补充”，而不是靠猜测。
- **给出下一步。** 针对缺口提出具体建议，并生成一段 500 字符以内的摘要草稿，所有需要你核实的内容都用方括号占位。
- **把诚实写进设计。** 不提供录取概率，不做刷量，也没有“把仓库包装成符合资格”的模式。

[查看完整示例简报](examples/pallets-click.md)，数据来自 `pallets/click` 在 2026-12-21 的公开记录。

## 快速开始

需要 **Node.js 22 或更新版本**。没有运行时依赖，不需要构建。

```bash
# 直接从 GitHub 运行
npx github:HUJIYBU/maintproof pallets/click

# 写成 Markdown 简报
npx github:HUJIYBU/maintproof pallets/click --output brief.md

# 输出机器可读的 JSON
npx github:HUJIYBU/maintproof pallets/click --format json --output brief.json
```

把 `pallets/click` 换成你自己的公开仓库即可。也接受完整 URL 和 `.git` 后缀：

```bash
npx github:HUJIYBU/maintproof https://github.com/owner/repo.git
```

从源码运行：

```bash
git clone https://github.com/HUJIYBU/maintproof.git
cd maintproof
node bin/maintproof.js owner/repo
```

### 参数

| 参数 | 作用 |
| --- | --- |
| `-f, --format <markdown\|json>` | 输出格式，默认 Markdown。 |
| `-o, --output <file>` | 写入文件，而不是输出到终端。 |
| `-h, --help` | 显示帮助。 |
| `-v, --version` | 显示版本。 |

可以通过只读环境变量 `GITHUB_TOKEN` 或 `GH_TOKEN` 提供可选令牌，以提高 GitHub API 限额。MaintProof 不接受命令行令牌参数，因为命令行参数可能进入 shell 历史和进程列表。

## 简报里有什么

1. **计划背景**：官方项目页面和申请入口。
2. **证据清单**：六个证据领域及各自状态。
3. **公开记录**：采用背景信号、90 天活动、365 天维护、发布记录和社区健康度。
4. **简短证据摘要草稿**：显示字符数，保留必须由你替换的占位符。
5. **缺口和下一步**：以及公开数据无法证明的事项。
6. **方法、来源与限制**：公开检查规则；JSON 输出还包含可复现的搜索查询。

## 三项公开检查

| 检查 | 达到“有支持”的条件 | 降级条件 |
| --- | --- | --- |
| **公开且具有开源许可证** | 仓库公开、未归档，且许可证被识别为 SPDX 许可证。 | 已归档 → 有限；Fork、缺少或无法识别许可证 → 部分。 |
| **近期默认分支活动** | 最近 90 天至少有 1 次默认分支提交，且在 90 天内有推送。 | 仅满足其中一项 → 部分；均无 → 有限。 |
| **可见的贡献与发布流程** | 365 天内有合并 PR，并且 90 天内有已关闭 Issue，或 365 天内有 GitHub Release。 | 有部分活动 → 部分；均无 → 有限。 |

这些是 **MaintProof 自己公开、可复核的经验规则，不是 OpenAI 的评审标准**。计划没有 MaintProof 式评分，是否入选由其自行决定。简报始终展示原始计数和规则，方便你核对或更新。

其余三项——**真实使用/采用证据、生态重要性、维护者身份和写权限**——始终标为“申请人补充”。Star 再多也不会被自动当成真实采用。

## 数据来源

只使用公开 GitHub REST API 的只读 `GET` 请求：

- 仓库元数据、公开可见性、许可证、归档/Fork 状态、Star、Fork、Watch 和最后推送时间；私有或内部仓库会在发起其他 API 请求前被拒绝，即使令牌有读取权限；
- 最近 90 天的默认分支提交；
- 最近 90/365 天的合并 PR；
- 最近 90 天新建和关闭的 Issue；
- 最近 365 天发布的 GitHub Release（GitHub 的分页列表最多可检查 1,000 条；列表被截断时计数显示为下界，“最新”改为“已检查记录中的最新”）；
- 贡献者数量（GitHub 能列出时显示精确值；如果历史过大、GitHub 拒绝列出贡献者，则显示 `unavailable`，不会估算，也不会当成 0）；
- GitHub 社区健康度及识别出的社区文件，包括目录形式的 Issue 模板；
- `.github/workflows` 下的工作流文件。

一份典型简报发起 11 次 API 请求；Release 较多时会增加。运行时不使用 GraphQL、浏览器、爬虫或大模型。

## 隐私、安全和限额

- **只读**：客户端只支持 `GET`，不能点赞、评论、提交 Issue、改文件或代交申请。
- **无遥测**：不会把简报发送到任何服务器，只输出到终端或你指定的文件。
- **令牌**：只从环境变量读取，只发送到配置的 GitHub API 地址，绝不会写入简报。建议使用细粒度的公开仓库只读令牌，或无权限的经典令牌。不要把令牌贴进 Issue、截图或简报。
- **不可信元数据**：仓库简介、主题和 Release 名称写入 Markdown 前会转义。
- **限额**：未登录访问 GitHub API 有严格限额；达到限额时会提示重置时间和只读令牌。搜索接口的限额更低且单独计算。

`GITHUB_API_URL` 可指向兼容 API（用于测试或企业代理）；一旦设置，令牌会发送到该地址。不要把它指向不信任的主机，也不要在不受你控制的仓库上使用不可信的令牌。

## 它不会做什么

- 不判定或承诺你符合资格，不估算入选概率。
- 不提交申请，不联系 OpenAI 或其他资助方。
- 不购买、刷取或伪造 Star、下载量、贡献者或用户。
- 不把无法核实的私有采用或包下载量写成事实。
- 不用含糊的正面标签掩盖缺失许可证、长期不活跃或没有发布等问题。
- 不替代官方条款，申请前请直接阅读官方说明。

## 申请 Codex for Open Source

该项目目前为入选维护者提供 6 个月包含 Codex 的 ChatGPT Pro、有条件的 Codex Security 访问权限，以及通过 Codex 开源基金提供的 API 额度。面向活跃、被广泛使用的公开项目的核心维护者或负责人；具有明确生态作用的项目也可以申请并解释原因。

[申请说明](docs/CODEX_FOR_OSS.md) 提供了实用清单、2026-12-21 查看到的官方表单字段，以及如何诚实地使用 MaintProof。计划细节可能变化，请始终以 [官方项目页](https://developers.openai.com/community/codex-for-oss) 和 [官方申请表](https://openai.com/form/codex-for-oss/) 为准。

> 生成简报不会让一个全新仓库自动具备竞争力。如果项目还没有真实用户、维护历史或生态作用，应先把这些做好。MaintProof 的目的是让真实工作更容易被看见，而不是给空项目化妆。

## 开发

```bash
git clone https://github.com/HUJIYBU/maintproof.git
cd maintproof
npm test
node bin/maintproof.js --help
```

测试离线运行，使用 Node 内置测试运行器和模拟的 GitHub 响应，无需安装任何依赖。受限沙箱中可用 `npm run test:single` 让测试在同一进程运行。

代码结构：

| 路径 | 职责 |
| --- | --- |
| `src/github.js` | 只读 GitHub 客户端、分页计数、限额错误。 |
| `src/collect.js` | 采集一次时间点快照。 |
| `src/report.js` | 公开检查、申请人补充项、下一步和报告结构。 |
| `src/draft.js` | 500 字符摘要草稿。 |
| `src/render-markdown.js` | 人类可读的 Markdown 渲染和安全转义。 |
| `src/cli.js`、`bin/maintproof.js` | 参数解析、输出和退出码。 |

欢迎贡献，详见 [CONTRIBUTING.md](CONTRIBUTING.md)；安全问题请按 [SECURITY.md](SECURITY.md) 私下报告。

## 许可证

[MIT](LICENSE) © MaintProof contributors。
