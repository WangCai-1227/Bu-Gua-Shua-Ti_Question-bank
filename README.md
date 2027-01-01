<p align="center">
  <img src="docs/logo.png" width="120" alt="不挂刷题 Logo" />
</p>

<h1 align="center">不挂刷题</h1>

<p align="center">
  <b>把资料变成自己的题库</b><br />
  一款本地优先、可选 AI 辅助的 Android 刷题与背诵工具
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Platform-Android%207.0%2B-3DDC84?style=flat-square&logo=android&logoColor=white" alt="Platform" />
  <img src="https://img.shields.io/badge/Version-1.1.7-2563eb?style=flat-square" alt="Version" />
  <img src="https://img.shields.io/badge/Java-17-f59e0b?style=flat-square&logo=openjdk&logoColor=white" alt="Java" />
  <img src="https://img.shields.io/badge/License-MIT-22c55e?style=flat-square" alt="License" />
  <img src="https://img.shields.io/badge/Data-Local--first-6366f1?style=flat-square" alt="Local-first" />
  <img src="https://img.shields.io/badge/AI-Optional%20%C2%B7%20BYOK-8b5cf6?style=flat-square" alt="AI" />
  <img src="https://img.shields.io/badge/QQ%20Group-1141135217-06b6d4?style=flat-square&logo=tencentqq&logoColor=white" alt="QQ Group" />
  <img src="https://img.shields.io/badge/PRs-welcome-brightgreen?style=flat-square&logo=github" alt="PRs Welcome" />
</p>

> 本仓库是「不挂刷题」的 Android 客户端源码，不包含微信小程序版本。  
> 仓库地址：<https://github.com/WangCai-1227/Bu-Gua-Shua-Ti_Question-bank>

**不挂刷题** 把 PDF、Word、Excel、Markdown、TXT、JSON 和常见图片里的复习资料整理成一套能刷、能背、能测的私有题库。无需注册账号，不依赖服务器，题目、答案、错题和笔记都留在本机；AI 只是可选项，密钥自持、结果只作候选，确认后才写回。

---

## ✨ 功能特性

- 📴 **本地优先，开箱即空**：首次启动是空题库，自己从本地选择文件导入；无需注册账号，不依赖服务器，核心功能离线可用，学习记录保存在本机。
- 📥 **多格式资料导入**：支持 PDF、Word（.docx）、Excel（.xlsx）、Markdown、TXT、JSON 和常见图片（单文件不超过 50 MB）。PDF 支持文字提取，扫描页、图文题或非标准排版可选 AI 整理。
- 🧩 **六种题型与导入处理**：单选、多选、判断、填空、简答、综合大题。按标准模板在本机解析；同一批导入中题型和题干都相同的重复题自动去除；简答、综合大题没有参考答案时会提示选择「手动编辑」或「一键通过」，空答案题也可以直接入库，之后补上参考答案即可。
- 🗂️ **题目管理**：题库页与题目目录均支持当前页内联批量管理、长按删除；题目可编辑题干、选项、答案、解析、章节、标签和配图；题目目录提供与题型、搜索联动的「错误分类」筛选（待补答案、答案异常、选项不完整、疑似重复、配图待处理；分类互斥不再重复计数），并支持跨题库搜题。
- 🔎 **首页章节 / 题型筛选**：课程名下方一行「全部章节 ▾ / 全部题型 ▾」，斜杠分隔、共用一条细底线，选中项变主题蓝并带短下划线；两个条件同时生效，行尾直接显示「可练 N 题」，无结果时提示「没有可练题目」并置灰开始按钮，练习范围与续练判断都跟着筛选走。
- 📚 **练习与复习**：顺序练习、随机练习、背诵模式和模拟考试。刷题页无顶部标题栏，选项按内容自动紧凑排版，左右拖动跟手翻页切题；答题卡、收藏、不确定、笔记、错题本、收藏夹和统计一应俱全。
- 🧠 **背诵模式**：进入后默认展开选项、参考答案、解析与自评，不需要再点「查看答案」；正确项自动标出，背诵自评不计入客观正确率。点「背诵这份题库」可先**按章节、题型多选背诵范围**（两排磁贴带实时题数，可叠加，点「全部」清空该维度），背诵中也能在设置里查看 / 重选范围或接着上次进度，背完可「再背一轮」沿用同一范围。
- 📤 **数据导出与备份**：题库可导出为 JSON、Markdown、Word、Excel 或带图片的 ZIP；完整数据包包含题目、图片、源文件、草稿、收藏、错题、笔记、练习进度、考试和设置（不含 API 密钥），支持保存、转发和校验后恢复。
- 🎨 **个性化与界面**：三套主题配色、浅色 / 深色 / 跟随系统、四档题目字号、新手蒙版引导；设置页末尾为可折叠的「关于与反馈」Bento 磁贴，内含关于我们、建议与反馈（微信二维码）、项目地址和 QQ 群。
- 🤖 **可选 AI 辅助**（默认关闭）：自行填写兼容 Chat Completions 的 HTTPS 接口、模型和密钥，用于把非标准资料整理成题目，或核对答案与补全解析（详见下方「AI 解析与 AI 补充」）。

---

## 🤖 AI 解析与 AI 补充

> [!NOTE]
> AI 是**可选的联网功能**（默认关闭），不配置也能使用全部基础功能。密钥默认只留在本次使用期间的内存里；只有主动点「保存并测试连接」才会把配置留在本机（含密钥，但不写入题库、导出文件或数据包）。**AI 结果只作候选，需要人工确认后才会写回**。

**1️⃣ AI 解析导入**：资料读取完成后，除了「按标准模板在本机解析」，还可以选「用 AI 解析或重构」，适合非标准排版、扫描页和图文混排的混合题库。发送前会检查 AI 配置并让你确认资料范围；解析结果会先进入导入摘要与草稿题目目录，经预览确认（或逐题核对）后才入库。PDF 只把真正需要看的页面（扫描页，或正文提到图示的页面）作为图片发送；纯文字页面只发送提取文字，不会给纯文字题关联整页图片。对于提到「如图」等配图的题目，会自动把页面里的图形/图表区域裁剪出来挂到该题上（文字版与扫描版 PDF 都在本机按版面检测裁切，扫描页也会尝试检测图形区域；AI 返回的配图框若是整页/大半页或坐标异常会被拒绝并回退到本地裁剪）；裁剪失败或找不到配图的题目会标记为「配图待处理」留在待处理草稿，可在题目编辑器里手动补充/替换图片，或确认无需配图，也可用题目目录的「配图待处理」分类筛选。公式显示：题干、选项、答案与解析支持 LaTeX 公式（行内 `\(...\)`、独占一行 `\[...\]`，同时兼容 `$...$` / `$$...$$`），Android 端内嵌离线 KaTeX 渲染（不联网、旧纯文本题目原样显示），AI 解析提示会要求公式用 LaTeX 输出并用 `imageBox` 只裁剪电路图、波形图这类无法用文本表达的图形；导入规范化会确定性剥离题干里原文括号标注的答案（`（ A ）`/`(D)`/`（√）`/`（答案：D）`等）并写入 `answer`，同时去掉选项的 `A.`、`A、` 等序号前缀，避免题干泄露答案或选项重复编号。

**2️⃣ AI 核对、补解析与补答案**：在题库里打开「AI 核对与补解析」，先选核对内容——「核对答案并补缺失解析」「只核对答案」「只补充缺失解析」或「AI 补缺失答案」，再按状态、题型、章节多选题目范围（支持全选 / 清空，每个分类显示已选 / 总数，再点一次可取消整类；不限题目数量，也可在「选择题目范围」弹层里逐题勾选，超过 20 题自动分段并行核对）。表单会显示已选题目数，并在发送前提示可能产生的 API 费用；AI 只补缺失项、不自动覆盖原题，逐题确认或一键采纳有效建议后才写回题库。导入摘要与草稿箱也提供「一键空答案」与「AI 补齐缺失答案」（草稿箱顶部任务卡汇总已可入库 X / 总题数与进度条，卡内两个入口写明『AI 补齐缺失答案 / N 题没有答案』『简答 / 大题设空答案 / N 题按无需作答处理』，底部唯一主按钮『批准 X 题入库』）；导入阶段禁止模型自行补全答案。导入、核对与补答案均分段并行请求（最多 3 并发）并动态显示题数/异常项/百分比，可随时取消。

**3️⃣ AI 辅助配置**：在「设置 → AI 辅助」填写 API 地址、模型名称和 API 密钥，可按模型能力勾选「此模型支持图片输入」，点「保存并测试连接」只发送一句短提示验证连通性（不含题库），配置会保存在本机（含密钥，不写入题库和完整数据包），下次打开可直接使用；不想保存可选「仅本次使用」，也可以随时「清除已保存的配置」。API 地址可填 `https://api.52pay.com/v1` 这类兼容 Chat Completions 的 HTTP/HTTPS 地址（缺少 `https://` 或误填 `/chat/completions` 会自动规范）。

| 导入：本机解析 / AI 解析 | AI 核对与补解析 | AI 辅助配置 |
| --- | --- | --- |
| ![导入页的 AI 解析入口](docs/screenshots/07-import-ai.png) | ![AI 核对与补解析表单](docs/screenshots/08-ai-audit.png) | ![AI 辅助配置页](docs/screenshots/09-ai-settings.png) |

---

## 📱 界面预览

| 首页（已导入题库） | 题库页 | 题目目录 |
| --- | --- | --- |
| ![首页](docs/screenshots/01-home.png) | ![题库页](docs/screenshots/02-library.png) | ![题目目录](docs/screenshots/03-questions.png) |
| **刷题页** | **背诵模式（默认展开答案与自评）** | **设置页：Bento 磁贴** |
| ![刷题页](docs/screenshots/04-practice.png) | ![背诵模式](docs/screenshots/05-memory.png) | ![设置页](docs/screenshots/06-settings.png) |
| **选择背诵范围（章节 / 题型）** | **预填当前范围，可继续背诵** | **背诵设置里查看 / 重选范围** |
| --- | --- | --- |
| ![选择背诵范围](docs/screenshots/11-recite-range.png) | ![继续背诵](docs/screenshots/12-recite-resume.png) | ![背诵设置](docs/screenshots/13-recite-settings.png) |

---

## 📦 下载安装

直接下载：[**不挂刷题 1.1.7（versionCode 24，1.3 MB）**](https://github.com/WangCai-1227/Bu-Gua-Shua-Ti_Question-bank/releases/download/apk-1.17/bugua-shuati-1.1.7-v24.apk)，或到本仓库的 **Releases** 页面选择版本。

- 📱 **系统要求**：Android 7.0（API 24）及以上
- 🌱 **首次启动**：默认空题库，点击「从本地选择文件」导入资料，或从完整数据包恢复；也可以先看「开始教程」
- 🔒 **无需联网**：日常导入、刷题、背诵、考试与备份全部在本机完成，只有主动使用 AI 时才会联网

---

## 🛠️ 从源码构建

### 环境要求

- JDK 17
- Android SDK（`compileSdk 35`、`targetSdk 35`）
- Android Studio，或命令行 Gradle（仓库自带 Gradle Wrapper，会自动下载 Gradle 8.9）

### Android Studio

1. 用 Android Studio 打开 `android-app` 目录
2. 等待 Gradle 同步完成（首次同步会下载依赖）
3. 连接设备或启动模拟器，运行 `app`，或使用 **Build → Build Bundle(s) / APK(s) → Build APK(s)**

### 命令行

```powershell
cd android-app
# 按本机环境设置 JAVA_HOME；如果未配置 ANDROID_HOME，请创建 local.properties 写入 sdk.dir=...
.\gradlew assembleDebug
```

产物位于 `android-app/app/build/outputs/apk/debug/app-debug.apk`。

**Release 构建与签名**：仓库不包含任何签名密钥。`app/build.gradle` 会在存在 `keystore.properties` 时使用发布签名，否则退回调试签名以便本地直接安装。若要发布自己的签名版本，在 `android-app/` 下放置 `keystore.properties`（字段 `storeFile`、`storePassword`、`keyAlias`、`keyPassword`）及对应 keystore 后执行 `.\gradlew assembleRelease`。`keystore/`、`keystore.properties`、`local.properties` 等已在 `.gitignore` 中忽略，请不要提交。

### 重新生成内嵌页面（可选）

App 的界面是打包在本地的一个单文件 HTML 页面：`android-app/app/src/main/assets/www/index.html`，由 WebView 直接加载，不访问任何远程页面。仓库已经包含生成好的页面，正常构建 APK 不需要重新生成。

只有修改了 `android-app/tools/web-src/` 下的界面源码或 `tools/sync.js`、`tools/sync.css` 后，才需要重新生成（只需要 Python 3，标准库即可）：

```bash
cd android-app
python tools/build_web.py
```

脚本会把 `tools/web-src` 的界面源码、样式、`tools/sync.js`、`tools/sync.css`、`tools/fflate.js`、`tools/pdf-inline.html`（内嵌 PDF.js）、图标（`tools/logo.svg`）以及真实微信二维码（`tools/about-qr.png`）拼装成新的 `index.html`。

---

## 📂 项目结构

```
.
├── android-app/                  Android 工程（Gradle 8.9 / AGP 8.7.3）
│   ├── app/
│   │   ├── build.gradle
│   │   └── src/main/
│   │       ├── AndroidManifest.xml
│   │       ├── java/com/bugua/shuati/
│   │       │   ├── MainActivity.java         WebView 容器、文件选择、导出/备份保存与分享桥接、安全区适配
│   │       │   └── ShareFileProvider.java    转发数据包的只读 FileProvider
│   │       ├── res/                          图标、主题与字符串
│   │       └── assets/www/index.html         打包好的前端单文件页面（WebView 加载）
│   ├── tools/
│   │   ├── build_web.py                      重新生成 assets/www/index.html
│   │   ├── web-src/                          界面源码（JS / CSS，负责各页面渲染与交互）
│   │   ├── sync.js / sync.css                Android 端补丁层（设置、题目目录、导入、关于与反馈等）
│   │   ├── fflate.js / pdf-inline.html       内嵌的 zip 与 PDF.js 库
│   │   └── about-qr.png / logo.svg / stamp.png
│   └── gradle/、gradlew、gradlew.bat、settings.gradle、build.gradle、gradle.properties
├── docs/
│   ├── logo.png                              应用 Logo
│   ├── screenshots/                          界面截图
│   └── wechat-qr.png                         作者微信二维码（联系反馈用）
├── .gitignore
├── .gitattributes
├── LICENSE
└── README.md
```

---

## 🔒 数据、隐私与权限

- 🏠 **数据全部保存在本机**：使用应用私有目录的 WebView 本地存储（localStorage），没有账号系统，没有云同步，也没有统计或广告 SDK；卸载或清除应用数据会丢失本机记录，请用「保存数据包」备份。
- 🛡️ **权限**：`INTERNET` 仅用于你主动配置并触发的可选 AI 请求（以及读取用户填写的 HTTPS 接口）；Android 9 及以下使用 `WRITE_EXTERNAL_STORAGE` 保存导出文件与备份，Android 10 及以上通过 MediaStore 写入系统「下载」目录，无需存储权限。App 启动和日常刷题不需要联网。
- 🔑 **AI 密钥**：默认只保存在当前页面内存中，退出应用后需重新填写；主动「保存并测试连接」时才会写入本机存储（仅供本机 AI 请求使用，不写入题库、导出文件或完整数据包），可随时「清除已保存的配置」。未配置 AI 不影响全部基础功能。
- 📖 **资料与版权**：请只导入自己合法获得的复习资料，仅用于个人学习。本项目不提供题库下载或搜题答案服务；导入的图片和文件仅保存在本机。

---

## 💬 反馈与交流

- 🐛 **GitHub Issues**：欢迎提交问题、使用建议或改进想法
- 🐧 **QQ 群**：`1141135217`（应用内「关于与反馈 → 加入 QQ 群」可一键复制群号）

---

## 📄 开源协议

本项目基于 [MIT License](LICENSE) 开源。

---

## 📝 更新日志

| 版本 | 日期 | 主要变更 |
| --- | --- | --- |
| **v1.1.7**（24） | 2027-01-01 | 背诵可按章节 / 题型选范围：题库详情点「背诵这份题库」先弹出「选择背诵范围」——章节、题型两排多选磁贴（带实时题数、可叠加、点「全部」清空该维度），底部实时显示「N 题 · 章节 · 题型」，0 题时禁用主按钮；开始后只背所选范围，顶部标题显示「背诵」；背诵中「设置」显示当前范围并可「重新选择」（预填当前范围，主按钮变成「继续背诵 · 第 x / n 题」），改范围会提示将替换上次进度并提供「继续上次背诵」；本轮结束「再背一轮」沿用同一模式与范围（不再跳回默认顺序练习）；首页默认背诵时按钮为「开始背诵」，筛选章节 / 题型后可直接进入背诵；首页「继续背诵」会回到背诵会话，不再被默认顺序练习覆盖 |
| **v1.1.6**（23） | 2026-12-28 | ① 修复本地解析 Excel/模板时「选项内容无效」导致整份资料失败（某题选项缺字母时选项数组出现空位，被校验拒绝；现按字母位补空并让该题进待处理，其余题照常入库）；② PDF 含图页较多时不再强制「仅整理文字」：按页自动分批（每批最多 10 张原页图 + 约 4600 字）带图识别，含图页上限提到 48 页，图示题的配图与答案识别更完整 |
| **v1.1.5**（22） | 2026-12-28 | 修复部分机型（如一加 / ColorOS）选完本地文件后内容为空、本地解析与 AI 整理都拿不到原文：选文件后先复制到 App 缓存目录再交给页面，文件名保持不变；读取失败会明确提示原因 |
| **v1.1.4**（21） | 2026-12-27 | AI 配置页测试连接报错说清楚：解析服务商返回的原因，`402` 明确提示余额不足、`401` 密钥无效、`400/404` 模型或地址不对、`429` 限频、`5xx` 服务不可用；并修复「测试失败的新密钥覆盖掉本机原本可用的配置」——现在只有测试通过才写入本机 |
| **v1.1.3**（20） | 2026-12-27 | AI 核对与补全的选题页改版为「答题卡矩阵 + 行式大题卡」：客观题（单选/多选/判断/填空）按章排成答题卡矩阵，**章节默认收起**（只留编号、健康条与计数），简答/综合大题一题一卡直接可见；批量磁贴收成一排 4 个（客观题 / 缺答案 / 缺解析 / 已完整）＋ 反选、清空；章标题与大题区都可收起/展开；点方格或大题卡即选并在预览条显示题号、题型、状态、小问数、答案字数与含图标记；任务选项压成一行四段 |
| **v1.1.2**（19） | 2026-12-27 | 修复导入带图片或源文件附件的题库后，作答保存提示「本机空间不足，当前修改尚未保存」：学习数据从 WebView localStorage（约 5 MB 配额）改存 App 内部文件（`AndroidBridge` 读写，临时文件 + 原子替换），旧数据首次启动自动迁移并清掉旧键；几百 MB 级题库带附件也能正常保存 |
| **v1.1.1**（18） | 2026-12-25 | 修复 AI 核对页分类多选点了没反应、无法取消（分组键里的冒号被截断，如「单选题」「第一章」点不动）；取消每次最多 20 题的限制，可逐题勾选任意数量并自动分段并行核对；补充两端自动化回归（分类多选选中/取消、逐题勾选、60 题核对分批） |
| **v1.1**（17） | 2026-12-24 | 修复导入后偶发「解析内容无效」导致整个题库存不进去（清洗控制字符与零宽字符、超长字段自动截断、载入与导出兜底）；首页新增「全部章节 / 全部题型」下拉筛选；导入上限提到 50 MB 并自动并行分批；错误分类改为互斥计数；公式支持内嵌离线 KaTeX |
| v1.0.11 | — | 首个公开版本：本地题库、多格式导入、六种题型、练习与背诵、模拟考试、错题与收藏、数据导出与完整数据包备份、可选 AI 辅助 |

---

<p align="center">
  <sub>如果这个项目对你有帮助，欢迎点个 Star ⭐</sub>
</p>
