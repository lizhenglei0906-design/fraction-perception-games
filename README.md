# 凑整块 · 够星星 · 跳到哪儿（感知分数交互小游戏 & AI 复现包）

> 《数学大厦 · 比较、分类与模式识别（9–15）》配套交互训练小工具。  
> 零第三方依赖、离线单机运行（原生 HTML + Canvas 2D + Web Audio），双击 `index.html` 即可开玩。

---

## 一、想直接体验（10 秒开玩）

在终端运行下面两行命令，或直接点击右上角 **Code → Download ZIP** 解压：

```bash
git clone https://github.com/lizhenglei0906-design/fraction-perception-games.git
cd fraction-perception-games
```

然后直接**双击打开 `index.html`**（无需联网、无需安装任何环境）：

1. **凑整块**：拖放或砸下 `1/d` 胶囊把单位 `1` 框补满，建立等值通分与整体单位 `1` 缩放感。
2. **够星星**：拉动挂墙老虎机拉杆拨出分子/分母，先定数再放行接星，建立分数大小趋势感与 `1` / `2` 边界感。
3. **跳到哪儿**：把薄荷梯形杯放到数轴猜测落点，观察等值同点、变单位长、除号平分、约分并组、假分数与加法双球。

常用快捷键：`1`/`2`/`3` 进游戏 · `Esc` 回入口 · `M` 静音 · 深链直达 `#g1` / `#g2/3` / `#g3/6`。

---

## 二、想自己用豆包 / DeepSeek / AI 一步步手搓复现

仓库 `prompts/` 目录内置完整复现提示词：

- **[三款感知分数游戏-豆包高还原5步提示词.md](./prompts/三款感知分数游戏-豆包高还原5步提示词.md)**（推荐，实测 DeepSeek V4.1 Flash 高还原复现）
- **[三款感知分数游戏-一页总览提示词.png](./prompts/三款感知分数游戏-一页总览提示词.png)**（4K 一页设计规范总览）

### 给豆包 / AI 的一键落地提示词（直接复制发送）

```text
请读取 GitHub 仓库 https://github.com/lizhenglei0906-design/fraction-perception-games 里的 prompts/三款感知分数游戏-豆包高还原5步提示词.md，帮我从零一步步落地这三款感知分数网页游戏：
1. 严格按文档里的「提示词 1 → 2 → 3 → 4 → 5」分 5 轮依次完成，不要跳过步骤，也不要一轮硬塞全部代码；
2. 第 1 轮完成共享视觉底座与入口后，先自检零原生 ctx.stroke()、所有圆角框显式用 INK.closed() 闭合无缺边、Val.to(t, delay) 不误传时长；
3. 第 2 轮完成 rules.js 后，运行 node build/selfcheck.js，确保 BigInt 独立验算零失败再进入第 3 轮；
4. 第 3–5 轮依次落地凑整块、够星星、跳到哪儿并逐项核对每轮文末的反例清单，最终输出双击 index.html 即可离线运行的完整目录。
```

### 附：本地跑数学自检（可选）

```bash
node build/selfcheck.js
```

---

## 目录说明

```text
├── index.html                                    # 双击直接打开游玩
├── css/                                          # 样式与内嵌霞鹜文楷子集字体
├── js/                                           # 引擎与三款游戏（ink/stage/rules/sfx/fx/shell/g1/g2/g3）
├── build/selfcheck.js                            # 独立 BigInt 数学与盘面穷举验算脚本
└── prompts/
    ├── 三款感知分数游戏-豆包高还原5步提示词.md      # 5 步分轮高还原复现提示词
    └── 三款感知分数游戏-一页总览提示词.png          # 4K 一页视觉与规则总览图
```
