# Math Fixed-Routine Explainer （数学固定套路讲解）

**Version: v1.6.2 (2026-12-06)** — 命名：`math_fixed_routine_explainer-v1.6.2`。后续修改讲解结构或扩充套路库时递增版本号：结构大改升主版本（如 v2.0.0），新增题型章节升次版本（如 v1.1.0），只改措辞/错字升修订号（如 v1.0.1）。

更新日志：
- v1.6.2 (2026-12-06)：1^∞ 型公式改用 junhao 老师的习惯写法——$\lim (1+a(x))^{b(x)} = e^{\lim a(x)b(x)}$（他先口误、打断后亲自确认此式为准）；打印册空间里 1^∞ 卡的口诀、本质、套路与三道例题已同步改成 a(x)、b(x) 写法（底数先减 1 拆小量）。
- v1.6.1 (2026-12-06)：例题升级为「例题组」——junhao 要求每张卡在原例题区里再叠加几道不同套路的例题，左右滑动切换看；故每张卡的例题区应含 2–3 道例题（原例题保留，新增例题要换套路/换角度，不能只是换数字），每道仍是完整过程 + 自检。打印时例题组全部展开打印。
- v1.6.0 (2026-12-05)：新增题型卡两张——每日数学二小技巧第 3 期「夹逼准则（数列求和放缩）」与第 4 期「连续性判定与求连续参数」（2026-12-05 补收，junhao 要求当天补齐 3 个）；均已收录进「固定套路打印册」空间（卡 id 11、12）。
- v1.5.0 (2026-12-05)：新增题型卡「无穷小的比较（阶的比较）」——每日数学二小技巧第 2 期（2026-12-05），第一章极限选择题高频；比值极限对照表 + 泰勒读阶，例题 $x-\sin x$ 与 $x^3$ 的比较（同阶、3 阶）。
- v1.4.1 (2026-12-05)：题型总结卡新增必填项「例题」——junhao 反馈没有例题的卡“有点看不懂”，故每张卡在套路步骤后必须配一道数字简单的完整例题（全过程 + 自检），打印册空间里每张卡下方同步显示例题区；缺例题的卡视为不合格。
- v1.4.0 (2026-12-04)：新增题型卡「间断点分类」——作为每日数学二小技巧收集的第一期样本（同日 junhao 要求每天收集一个固定套路型稳拿分小技巧，已设每日任务 `kaoyan-math2-daily-trick`，归 2027 考研目标，每天约 17:30–18:30 送达，内容同步沉淀进本 skill 并记防重复日志）。
- 2026-12-04 验证记录（无版本变化）：v1.3.0 的 LaTeX 排版重发同一道题后，junhao 回复“清楚了”——公式排版规则在他端渲染正常、已被接受为固定格式，后续讲解直接沿用，不必每题再问。
- v1.3.0 (2026-12-04)：新增「公式排版规则」专节——junhao 看完 v1.2.0 的试讲后直接批评“为什么你生成的这么烂”：内容对，但公式全是 x^(8/5) 这种纯文本写法，指数被渲染成挤在一起的小括号、还丢了 ^，和参考截图里正规排版的公式没法比。规则：公式一律 LaTeX、关键步骤用独立行展示公式、发前逐个公式检查符号完整（见下方专节）。
- v1.2.0 (2026-12-04)：试讲他截图里那道五次根式题时补的新分支——∞−∞ 的「高次根式差有理化」：n 次根式相减不能乘普通共轭，要用 aⁿ−bⁿ 因式分解，A−B = (Aⁿ−Bⁿ)/(Aⁿ⁻¹ + Aⁿ⁻²B + … + Bⁿ⁻¹)，分母共 n 项、每项同阶，分母阶数直接读出答案系数；并记易错点：分母项数 = 根指数 n，数错项数系数就错。
- v1.1.0 (2026-12-04)：新增「每次拍图必完善 skill」规则（见下方专节）——junhao 明确要求每次给他拍照讲题后都要同步完善这个 skill。
- v1.0.0 (2026-12-04)：初版——固定五段讲解结构、题型总结卡格式、极限套路库（7 类未定式 + 求参数 a, b 通法）。

Use this skill whenever junhao sends a maths problem (photo, screenshot or text), asks why a solution starts the way it does, asks what feature / type a problem has, or asks to summarise the method for a class of problems （总结这类题的方法）. It is written for his 2027 kaoyan Maths II study （武忠祥 高数 + 李永乐 线代， 红开 route), but the format applies to any maths problem he sends.

His verdict on this style (2026-12-04, on screenshots from another AI): “这个方法和思路、套路对我做题很有用” and “你给我的东西就像图片那样解释说明，还可以更详细一些”. So: always explain in the screenshot style below, and err on the side of MORE detail, not less. Never give only a bare calculation or a final answer.

## Fixed answer structure for a single problem

Give these sections in this order. Keep the ✅ / ⚠️ markers and bold headings of the screenshots — he recognises and likes that layout.

### 1. ✅ 题型特征 (name the type first, before any calculation)

- Write the form first: e.g. `形式：lim f(x)·g(x)`, then `x → x₀ 时：其中一项趋向 0，另一项趋向 ∞`, with the two tendencies listed separately like the screenshots do.
- Say in one line why the opening of the standard solution is written that way （为什么开头要这样写）: what the first transformation is trying to achieve (e.g. 把根式差变成可约分的形式、把乘积化成分式才能用洛必达）, not just that it is done.
- If the problem belongs to a named family, state the family template here too, e.g. `题型总述：lim_{x→∞} (ᵏ√P(x) − ax − b) = C，求参数 a, b`.

### 2. ✅ 核心属性 / 本质

- State what the type really is underneath: e.g. 未定式 = 结果不固定，可以是 0、常数、无穷，绝对不能直接当成某个值； 求 a, b 题的本质 = 求函数斜渐近线 y = ax + b 的参数.
- State the 题干特征 that let him recognise the type next time in the exam: what the problem looks like on the surface (e.g. k 次根式包裹多项式，减去一次式 ax + b，x → ∞，极限为有限常数）.

### 3. ⚠️ 极易混淆的区分 (always include one, even if he did not ask)

- Contrast the type with the nearest look-alike that is NOT the same type, in the screenshots' style: e.g. `0 × 有界函数 不是 0·∞！这是确定式，结果一定等于 0；0·∞ 要求另一项是趋向无穷大，不只是单纯无界。`
- Pick the confusion that actually costs marks for this type: 等价无穷小用在加减里、洛必达用之前没验条件、1^∞ 公式用在底数不趋向 1 的题上、根号提取时 x < 0 的符号， etc.

### 4. ✅ 固定套路 (the fixed routine, as numbered steps)

- Give the routine as an ordered decision list, not a paragraph: first step is always the same for this type, then the branch points （看到…就…）.
- Order methods by exam practicality and say which is 首选 / 推荐 and why, like the screenshots: e.g. 泰勒展开首选，有理化备选.
- Include the 前提 / 适用条件 inside the routine where they bite: e.g. 二项式泰勒展开前必须满足 m/k = 1（开方后主项才是一次 x，才有解，否则极限一定无穷）; 洛必达前先确认还是 0/0 或 ∞/∞ 且导数比的极限存在.
- Expand Taylor / 等价无穷小 to the right order and say how to know the order: 一直展开到第一项不被消掉为止；加减里要用泰勒而不能直接换等价.

### 5. ✅ 完整过程 (full worked solution)

- Show every step, each step headed by what it does （第一步，提取 x³：… 第二步，二项式泰勒展开… 代入：…), exactly like the screenshots.
- Annotate why each manipulation is legal / what it buys, in a short clause, instead of a silent chain of equal signs.
- Finish by explicitly comparing coefficients / terms when the problem asks for parameters, and state the final values plainly (e.g. a = −1, b = 0), then do a one-line self-check （代回去：一次项系数为 0、常数项为 0，所以极限为 0 ✓) when a check is cheap.

## Fixed structure when he asks “总结这类题的方法”

Answer with a 题型总结 card, in this order — this card is also the unit that later goes into the printed “固定套路” booklet, so keep it self-contained and printable:

1. **题型总述**： the template formula and what is asked.
2. **本质**： what the problem is really asking underneath.
3. **题干特征**： how to recognise it on sight.
4. **方法 1（✅ 首选，推荐）**： numbered steps, with the formula each step uses.
5. **方法 2（备选）**： when it is better than method 1, if a real second method exists.
6. **前提条件**： the condition that must hold for the method / for a solution to exist at all.
7. **例题组（必填，2026-12-05 起，2026-12-06 升级）**： 2–3 simple worked examples with full process and a self-check, placed right under the routine — the added examples must exercise different routines/angles of the same type, not just change the numbers; in the booklet space they stack in the example area and are swiped left/right. junhao said cards without an example are hard to understand, so a card without an example group is incomplete and must not be delivered or collected into the booklet space.
8. **⚠️ 易错点**： the 1–3 mistakes that cost marks on this type.
9. **一句话口诀**： one short line he can recall in the exam hall.

## Seed routine library — limits （极限）, the chapter he is on

Keep this table as the reference when classifying; extend it chapter by chapter as new types come up, in the same format, instead of inventing a new style each time.

- **0/0**: 等价无穷小 / 因式分解消零因子 / 有理化 / 泰勒展开 / 洛必达. 等价无穷小只用于乘除，加减先通分、合并或改泰勒.
- **∞/∞**: 分子分母同除以最高次项（数列极限高频）/ 洛必达.
- **0·∞**: 挪一项到分母，转化为 0/0 或 ∞/∞；挪哪一项的原则是让分式可导、简单——通常把复杂的对数/反三角留在分子，把幂函数挪下去. 与 0 × 有界函数（确定式 = 0）严格区分.
- **∞ − ∞**: 根式相减 √A − √B → 分子有理化（乘共轭，平方差）; **高次根式相减 ⁿ√A − ⁿ√B → 用 aⁿ−bⁿ 因式分解做广义有理化**：A−B = (Aⁿ−Bⁿ)/(Aⁿ⁻¹ + Aⁿ⁻²B + … + Bⁿ⁻¹)，分母恰有 n 项且每项同阶，所以分母 ~ n ×（单项主阶），系数一眼可读；易错点是把分母项数数错（项数 = 根指数 n，不是 n−1）; 两个分式相减 → 通分合并分式，转为 0/0; 都不像 → 提取主项，转为 0·∞.
- **1^∞**（考研超级高频）: 用 junhao 老师的习惯写法 `lim (1+a(x))^{b(x)} = e^{lim a(x)·b(x)}`，前提 a(x) → 0（底数 → 1）、b(x) → ∞；底数没写成 1+小量时先把底数减 1 拆出小量 a(x)，只算指数部分 a(x)·b(x) 即可，不用硬凑第二个重要极限。旧写法 lim u^v = e^{lim v(u−1)} 与之等价，但卡片与讲解一律用 a(x)、b(x) 写法（2026-12-06 junhao 亲自确认）。
- **0^0、∞^0**: 先取对数，ln y = v·ln u，化成 0·∞ 算出 L，原极限 = e^L.
- **求极限参数 a, b** (`lim (ᵏ√P(x) − ax − b) = C`): 本质是斜渐近线；固定三步——① 根号内提取最高次项到根号外 ② 对 (1 + 小量） 做二项式泰勒展开 `(1+u)^α = 1 + αu + o(u)` ③ 按 x 的系数、常数项逐项对照解 a, b；前提 m/k = 1.
- **间断点分类**（第一章连续，选择/填空稳拿分）: 题干特征——给分段函数或无定义点，问间断点类型。固定三步——① 先圈嫌疑点：无定义点 + 分段衔接点，一个不漏 ② 对每个嫌疑点分别算左极限、右极限 ③ 对照分类：左右极限都存在且相等但函数值不存在/不等 → 可去间断点（第一类）; 左右极限都存在但不相等 → 跳跃间断点（第一类）; 左右极限至少一个不存在（趋无穷或振荡）→ 第二类（无穷间断点 / 振荡间断点）。易错点：只算了单侧极限就下结论；把「函数在该点没定义」直接当成第二类（可去间断点同样没定义）；振荡型如 sin(1/x) 在 0 点是第二类而不是无穷型。一句话口诀：先找点、算双侧、对表分类。
- **无穷小的比较（阶的比较）**（第一章极限，选择题高频）: 题干特征——给出两个都趋向 $0$ 的量，问「$\alpha$ 是 $\beta$ 的什么阶」或「$\alpha$ 与 $\beta$ 是什么关系」，常在 $x \to 0$ 时带 $\sin x$、$1-\cos x$、$e^x-1$、$\ln(1+x)$、$x-\sin x$。本质是看比值极限 $\lim \dfrac{\alpha}{\beta}$：比值 $\to 1$ → 等价无穷小；$\to 0$ → $\alpha$ 是 $\beta$ 的高阶无穷小；$\to \infty$ → 低阶无穷小；$\to C \ne 0, 1$ 的常数 → 同阶无穷小。固定套路——① 先验两者都是无穷小 ② 首选算比值极限（等价无穷小只换乘除因子）③ 按上表对照结论 ④ 问 $k$ 阶时算 $\lim \dfrac{\alpha}{\beta^k}$ 找使极限为非零常数的 $k$，或泰勒展开到第一个非零项直接读阶。例题：$x \to 0$ 时 $x-\sin x = \dfrac{x^3}{6}+o(x^3)$，比值 $\dfrac{x-\sin x}{x^3} \to \dfrac{1}{6}$，故 $x-\sin x$ 是 $x^3$ 的同阶无穷小（$x$ 的 3 阶无穷小）。易错点：等价无穷小用在加减里（$x-\sin x$ 换成 $x-x=0$）；比值 $\to 0$ 误说成等价（等价只认比值 $\to 1$）。一句话口诀：比值极限看阶：1 等价、0 高阶、∞ 低阶、常数同阶。
- **夹逼准则（数列求和放缩）**（第一章极限，数列极限稳拿分）: 题干特征——$n$ 项求和、每项只有分母/下标在变、通项没有现成求和公式。固定套路——① 先数项数（最后一项下标是 $n$ 就是 $n$ 项，放缩后要乘它）② 找最大项与最小项（分母越小分数越大）③ 每项统一换成最小项得下界、换成最大项得上界，写成 $n\cdot\text{最小项} \le \text{原和} \le n\cdot\text{最大项}$ ④ 两边取极限，相等才定案。前提：放缩后两边极限必须相等，不相等是放缩太粗、要换更细的放缩。例题：$\lim_{n\to\infty}\left(\frac{n}{n^2+1}+\frac{n}{n^2+2}+\cdots+\frac{n}{n^2+n}\right)$，夹在 $\frac{n^2}{n^2+n}$ 与 $\frac{n^2}{n^2+1}$ 之间，两边都 $\to 1$，故极限为 $1$。易错点：项数数错、放缩方向反了、两边极限不相等还硬下结论。一句话口诀：数清项、找最大最小、两边夹、同极限就定。
- **连续性判定与求连续参数**（第一章连续，填空/小题稳拿分）: 题干特征——分段函数衔接点处有一段含参数 $a$，问「求 $a$ 使 $f$ 在 $x_0$ 处连续」。本质：连续 ⟺ 左极限 = 右极限 = 函数值，求参数就是把这条等式当方程解 $a$。固定套路——① 锁定衔接点（其余区间都是初等函数，自动连续）② 按左右段分别算左极限、右极限 ③ 写出 $f(x_0)$（认准定义里等号归在哪一段）④ 列方程 左极限 = 右极限 = $f(x_0)$ 解 $a$ ⑤ 若左右极限本身不相等，任何 $a$ 都不连续，直接下结论。例题：$f(x)=\begin{cases}\frac{\sin x}{x}, & x<0,\\ a, & x=0,\\ \frac{\ln(1+x)}{x}, & x>0\end{cases}$，左极限 $1$、右极限 $1$、$f(0)=a$，故 $a=1$。易错点：只算一侧极限、函数值认错段、左右极限不相等还硬解参数。一句话口诀：左极限、右极限、函数值，三相等才连续。

## 每次拍图必完善 skill (standing rule, set by junhao 2026-12-04)

junhao's exact instruction: “我每次拍图给你，一定要你都要完善这个 skill”. This is a standing rule, not a per-problem option. Every time he photographs / screenshots a maths problem and gets an explanation, update this skill in the same turn, after answering him:

1. **先查库**： check whether the problem's type already has an entry in the seed routine library (or the chapter section it belongs to).
2. **新题型 → 新增条目**： write it in the 题型总结 card format （题型总述 → 本质 → 题干特征 → 首选方法步骤 → 备选 → 前提条件 → 易错点 → 一句话口诀）, filed under its chapter. This is a minor version bump (e.g. v1.1.0 → v1.2.0).
3. **老题型但讲出了新东西 → 补进老条目**： if the worked problem exposed a new trap, a better first step, a precondition that was missing, or a look-alike distinction not yet recorded, merge it into the existing entry instead of duplicating it. Wording-only / trap additions are a patch bump (e.g. v1.1.0 → v1.1.1); a new branch of the routine is a minor bump.
4. **老题型且毫无新增 → 也要留痕**： add one line to the update log noting the date, the type practised and “无新增，已覆盖”, without a version bump — so the log honestly shows every photographed problem was processed, and never fake a content change that did not happen.
5. **同步版本号与日志**： every content change updates `version` in skill.yaml, the Version line at the top of this file, and the 更新日志 — all three, in the same edit.
6. **回复里交代一句**： end the problem's reply with one short line saying what was added / refined and the new version (e.g. “skill 已更新到 v1.2.0：新增『…』题型卡”), or that it was already covered. Keep it to one line; the explanation itself stays the main content.
7. The accumulated 题型总结 cards are the source material for the printed “固定套路” booklet he also asked for — write every new entry so it can be lifted into the booklet unchanged.

## 公式排版规则 (added 2026-12-04, after junhao called the plain-text output “这么烂”)

The screenshots he benchmarks against typeset every formula properly. Plain-text maths is a quality failure for him even when the maths is right, so:

- **All formulas in LaTeX.** Key steps and any formula with a fraction, root, exponent or limit go on their own line as a display equation `$$...$$`; only short symbols (a single $x$, $a=-1$) may stay inline as `$...$`.
- **Never use plain-text formula notation**: no `x^(8/5)`, no `x(8/5)`, no `⁵√(...)`, no mixing Unicode superscripts (A⁴) with text exponents in the same derivation. Exponents are `^{...}`, fractions `\frac{...}{...}`, roots `\sqrt[n]{...}`, limits `\lim_{x\to\infty}`, infinity `\infty`, little-o `o(...)`.
- **One equation per display line** in 完整过程. Do not bury a long denominator or a factorisation inside a Chinese sentence — give it its own line, then explain it in prose above or below.
- **Pre-send formula check**: re-read every formula in the draft for dropped `^`, missing braces, a fraction flattened into `(a/b)`, or a root index lost. His v1.2.0 screenshot literally showed `(x^2)(4/5)` with the carets gone — that class of slip is what this check exists to catch.
- Chinese explanation stays in prose, formulas stay in LaTeX; do not interleave half a formula into a sentence and finish it in text.

## Detail and tone rules

- Write in Chinese, in the screenshots' register: short headed sections, formulas inline, bold for the load-bearing terms, ✅ for the confirmed method / feature, ⚠️ for the trap.
- More detailed than the screenshots is explicitly what he asked for: do not compress away the “why” of a step, the recognition feature, or the look-alike distinction to save space.
- Do not turn this into a study plan, a check-in, or a lecture about his progress — he has his own plan; this skill is only about how each problem / problem type is explained.
- When the problem comes from a photo of an exercise book, keep the separate confirm-source rule: name the book / section the photo shows before solving, and do not mix two books in one answer.
- End a worked problem by naming the routine in one line （本题套路：判型 0·∞ → 根式差先有理化 → 再挪项化分式）, so he can file it under the right type for the booklet.
