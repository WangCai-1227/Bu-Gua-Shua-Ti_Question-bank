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
  <img src="https://img.shields.io/badge/Version-1.0.11-2563eb?style=flat-square" alt="Version" />
  <img src="https://img.shields.io/badge/Java-17-f59e0b?style=flat-square&logo=openjdk&logoColor=white" alt="Java" />
  <img src="https://img.shields.io/badge/License-MIT-22c55e?style=flat-square" alt="License" />
  <img src="https://img.shields.io/badge/Data-Local--first-6366f1?style=flat-square" alt="Local-first" />
  <img src="https://img.shields.io/badge/AI-Optional%20%C2%B7%20BYOK-8b5cf6?style=flat-square" alt="AI" />
  <img src="https://img.shields.io/badge/QQ%20Group-1141135217-06b6d4?style=flat-square&logo=tencentqq&logoColor=white" alt="QQ Group" />
  <img src="https://img.shields.io/badge/PRs-welcome-brightgreen?style=flat-square&logo=github" alt="PRs Welcome" />
</p>

> 本仓库是「不挂刷题」的 Android 客户端源码，不包含微信小程序版本。  
> 仓库地址：<https://github.com/WangCai-1227/->

**不挂刷题** 把 PDF、Word、Excel、Markdown、TXT、JSON 和常见图片里的复习资料整理成一套能刷、能背、能测的私有题库。无需注册账号，不依赖服务器，题目、答案、错题和笔记都留在本机；AI 只是可选项，密钥自持、结果只作候选，确认后才写回。

---

## ✨ 功能特性

- 📴 **本地优先，开箱即空**：首次启动是空题库，自己从本地选择文件导入；无需注册账号，不依赖服务器，核心功能离线可用，学习记录保存在本机。
- 📥 **多格式资料导入**：支持 PDF、Word（.docx）、Excel（.xlsx）、Markdown、TXT、JSON 和常见图片（单文件不超过 10 MB）。PDF 支持文字提取，扫描页、图文题或非标准排版可选 AI 整理。
- 🧩 **六种题型与导入处理**：单选、多选、判断、填空、简答、综合大题。按标准模板在本机解析；同一批导入中题型和题干都相同的重复题自动去除；简答、综合大题没有参考答案时会提示选择「手动编辑」或「一键通过」，空答案题也可以直接入库，之后补上参考答案即可。
- 🗂️ **题目管理**：题库页与题目目录均支持当前页内联批量管理、长按删除；题目可编辑题干、选项、答案、解析、章节、标签和配图；题目目录提供与题型、搜索联动的「错误分类」筛选（待补答案、无参考答案、疑似重复、选项异常、答案异常），并支持跨题库搜题。
- 📚 **练习与复习**：顺序练习、随机练习、背诵模式和模拟考试。刷题页无顶部标题栏，选项按内容自动紧凑排版，左右拖动跟手翻页切题；答题卡、收藏、不确定、笔记、错题本、收藏夹和统计一应俱全。
- 🧠 **背诵模式**：进入后默认展开选项、参考答案、解析与自评，不需要再点「查看答案」；正确项自动标出，背诵自评不计入客观正确率。
- 📤 **数据导出与备份**：题库可导出为 JSON、Markdown、Word、Excel 或带图片的 ZIP；完整数据包包含题目、图片、源文件、草稿、收藏、错题、笔记、练习进度、考试和设置（不含 API 密钥），支持保存、转发和校验后恢复。
- 🎨 **个性化与界面**：三套主题配色、浅色 / 深色 / 跟随系统、四档题目字号、新手蒙版引导；设置页末尾为可折叠的「关于与反馈」Bento 磁贴，内含关于我们、建议与反馈（微信二维码）、项目地址和 QQ 群。
- 🤖 **可选 AI 辅助**（默认关闭）：自行填写兼容 Chat Completions 的 HTTPS 接口、模型和密钥，用于把非标准资料整理成题目，或核对答案与补全解析（详见下方「AI 解析与 AI 补充」）。

---

## 🤖 AI 解析与 AI 补充

> [!NOTE]
> AI 是**可选的联网功能**（默认关闭），不配置也能使用全部基础功能。密钥只留在本次使用期间的内存里，不写入题库、导出文件或数据包；**AI 结果只作候选，需要人工确认后才会写回**。

**1️⃣ AI 解析导入**：资料读取完成后，除了「按标准模板在本机解析」，还可以选「用 AI 解析或重构」，适合非标准排版、扫描页和图文混排的混合题库。发送前会检查 AI 配置并让你确认资料范围；解析结果会先进入导入摘要与草稿题目目录，经预览确认（或逐题核对）后才入库。

**2️⃣ AI 核对与补解析**：在题库里打开「AI 核对与补解析」，先选核对内容——「核对答案并补缺失解析」「只核对答案」或「只补充缺失解析」，再按状态、题型、章节多选题目范围（支持全选 / 清空，每个分类显示已选 / 总数，再点一次可取消整类）。表单会显示已选题目数，并在发送前提示可能产生的 API 费用；AI 只补缺失项、不自动覆盖原题，逐题确认或一键采纳有效建议后才写回题库。

**3️⃣ AI 辅助配置**：在「设置 → AI 辅助」填写 API 地址、模型名称和 API 密钥，可按模型能力勾选「此模型支持图片输入」，点「保存并测试连接」只发送一句短提示验证连通性（不含题库），也可以「仅保存到本次页面」。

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

---

## 📦 下载安装

到本仓库的 **Releases** 页面下载最新 APK（当前版本 `1.0.11` / `versionCode 12`）安装即可。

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
- 🔑 **AI 密钥**：只保存在当前页面内存中，不写入本机存储、题库、导出文件或完整数据包，退出应用后需重新填写；未配置 AI 不影响全部基础功能。
- 📖 **资料与版权**：请只导入自己合法获得的复习资料，仅用于个人学习。本项目不提供题库下载或搜题答案服务；导入的图片和文件仅保存在本机。

---

## 💬 反馈与交流

- 🐛 **GitHub Issues**：欢迎提交问题、使用建议或改进想法
- 🐧 **QQ 群**：`1141135217`（应用内「关于与反馈 → 加入 QQ 群」可一键复制群号）
- 💬 **微信**：应用内「设置 → 关于与反馈 → 建议与反馈」显示微信二维码，可扫码添加

<p align="center">
  <img src="docs/screenshots/10-feedback.png" width="280" alt="建议与反馈" />
</p>

---

## 📄 开源协议

本项目基于 [MIT License](LICENSE) 开源。
