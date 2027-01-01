# Play Trick

轻量、写实向桌面恶趣味互动程序（桌面宠物衍生版），基于 **Tauri v2 + Rust + WebView2 + Vite v6** 构建。

透明叠加层覆盖全桌面（支持多屏与混合 DPI），默认鼠标穿透，不干扰正常办公，同时支持全局鼠标互动与独立玩法扩展。

## 当前玩法

### 蟑螂（美洲大蠊）
- **写实程序化渲染**：多层渐变油亮外壳、前胸背板双斑、半透明带脉络复翅、带倒刺六足、三角步态与持续探测触角。
- **数量可控**：可在设置页调整桌面最多蟑螂数量（1–50），从屏幕边缘陆续爬入。
- **鼠标驱赶**：鼠标靠近触发受惊逃窜与短暂翅振。
- **点击打死（拍扁 + 爆浆）**：左键点中后压扁裂壳、六足短暂抽搐后定格，渗出暗黄/黄褐色体液污渍与飞溅微粒，配 Web Audio 合成甲壳碎裂音效。
- **定时拉粑粑**：爬行间隙排出偏写实颗粒状深褐色粪粒。
- **自动淡出 & 一键清理**：尸体默认停留 8 秒、粑粑默认停留 13 秒后淡出（均可调），带数量上限，支持托盘与设置页一键清理。

### 屎壳郎（蜣螂）
- **写实倒推滚球**：金属黑蓝硬壳、锯齿状铲形前足、头部小角，采用真实背对粪球倒退滚动姿势，粪球带旋转颗粒纹理与淡出拖痕。
- **跨玩法生态联动**：自动循味收割桌面上的蟑螂颗粒粑粑，把粪球越滚越大，滚满后一路推出屏幕边缘运回巢穴。
- **反差鼠标互动**：
  - 鼠标快速扫过粪球：将粪球踢飞弹墙，屎壳郎愣住后追过去重新推。
  - 左键点击粪球：将粪球戳爆炸散成一堆颗粒粑粑。
  - 左键点击屎壳郎：硬壳拍不死，发出清脆敲壳声并弹翻仰面装死，几秒后挣扎翻身继续干活。

## 架构与技术栈

| 层次 | 技术 | 用途 |
| --- | --- | --- |
| 桌面框架 | Tauri v2 | Rust 后端、窗口管理、系统托盘、IPC、NSIS / MSI 打包 |
| 系统 WebView | Microsoft Edge WebView2 | 透明叠加层与设置界面渲染 |
| Win32 原生 | `windows` crate 0.58 | 鼠标穿透（`WS_EX_TRANSPARENT`）、全局鼠标钩子（`WH_MOUSE_LL`）、多显示器虚拟桌面坐标归一化 |
| Tauri 插件 | `tauri-plugin-autostart` / `tauri-plugin-dialog` | 开机自动启动、系统原生对话框 |
| 配置持久化 | `serde` / `serde_json` | 本地 `settings.json` 读写与同步 |
| 前端与渲染 | 原生 HTML5 / CSS3 / ES Modules + Canvas 2D + Web Audio API | 零框架轻量实现与程序化音效 |
| 构建与发布 | Vite v6 + GitHub Actions | 多页打包（`index.html` + `settings.html`）与 Windows 安装包自动构建 |

## 项目结构

```text
play-trick/
├── index.html                      # 透明全屏叠加层入口
├── settings.html                   # 极简多玩法设置窗口入口
├── src/
│   ├── overlay.js                  # 叠加层主循环与事件分发
│   ├── settings.js / settings.css  # 按玩法分 Tab 的极简设置 UI
│   ├── bridge.js                   # Tauri IPC / 浏览器预览双模式桥接
│   ├── defaults.js                 # 默认配置与参数校验
│   ├── audio.js                    # Web Audio 程序化音效
│   └── modes/
│       ├── registry.js             # 多玩法注册表
│       └── cockroach/              # 蟑螂玩法逻辑与渲染器
├── src-tauri/
│   ├── Cargo.toml
│   ├── tauri.conf.json
│   ├── capabilities/default.json
│   └── src/
│       ├── lib.rs                  # 命令注册、托盘菜单与窗口生命周期
│       ├── settings.rs             # settings.json 持久化
│       └── win32.rs                # 鼠标穿透与 WH_MOUSE_LL 全局钩子
└── .github/workflows/build-windows.yml
```

## 扩展新玩法

1. 在 `src/modes/<new-mode>/` 下实现玩法工厂函数（支持 `update / render / onMouseMove / onMouseClick / clearMess`）。
2. 在 `src/modes/registry.js` 注册该玩法。
3. 在 `src/settings.js` 的 `MODE_PANELS` 中添加该玩法对应的独立设置面板，并在 `src/defaults.js` 与 `src-tauri/src/settings.rs` 补充默认配置。

## 本地开发与构建

### 环境要求（Windows）
- Node.js 20+
- Rust 工具链（`rustup` / `cargo`）
- Visual Studio C++ 构建工具（MSVC + Windows SDK）

### 常用命令

```bash
# 安装前端依赖
npm install

# 仅浏览器预览（无需 Rust，自动切至淡色背景并附带预览控制条）
npm run dev

# 启动完整 Tauri 桌面开发模式
npm run tauri -- dev

# 构建安装包（NSIS .exe、MSI .msi 与便携 .exe）
npm run tauri -- build
```

构建产物位于：
- 便携版：`src-tauri/target/release/play-trick.exe`
- NSIS 安装包：`src-tauri/target/release/bundle/nsis/`
- MSI 安装包：`src-tauri/target/release/bundle/msi/`

### Windows 7 兼容版（`win7-electron` 分支）

使用 **Electron 22.3.27**（最后一个官方支持 Win7 的版本）复用同一套前端代码，无需安装 WebView2，开箱即用：

```bash
# 本地启动 Win7 兼容版预览
npm run electron:dev

# 打包 Win7 便携版 .exe 与 NSIS 安装包（输出在 dist-electron/）
npm run electron:build
```

## 信息与联系

- 版本：`v0.2.0`
- 微信：`toolman2004`
