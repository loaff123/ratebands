# RateBands

[Open the live calculator · 在线体验](https://loaff123.github.io/ratebands/)

Pay 100 today, receive 230 next period and spend 132 on closure. Both 10% and 20% give zero net present value. A calculation that stops at the first internal rate of return (IRR) misses where the project turns negative again.

RateBands finds all distinct break-even rates for equally spaced cash flows and shows how the answer changes when the amounts are uncertain. The browser and command line use the same integer solver. No account, network data or runtime packages are needed for the calculation.

## Try a decision

Open the closure example. Increase the discount rate from 12% to 15%. At 12% the base NPV is **+0.127551** but the low case is **−0.031888**. At 15% every allowed cash flow gives a positive NPV. Try the touching root example next. There the base NPV reaches zero without changing sign.

Edit the low, base and high net amounts and choose **Recalculate**. Enter payments as negative numbers. Expand a root for its rational bounds and point signs. Each table row covers the open interval between consecutive numbered roots. The curve uses 161 samples and can hide close crossings. Changing the chart window leaves the all-rate table intact.

## Run a real example

With Node.js 24.22.3, from this directory, run

```sh
node cli.mjs demo
```

For the [November 2024 US Treasury ten-year note](DATA.md), 99.220075 per 100 of face value implies **2.173499989577% per half-year** and **4.34699998% nominal annual**, matching the published 4.347% when rounded. The 2% half-year discount rate used for the separate NPV calculation gives 2.823854 per 100. See [expected output](evidence/demo.json).

```sh
node cli.mjs sample touch
node cli.mjs sample T10-20241105
node cli.mjs run examples/closure.csv 12 audit12
node cli.mjs check examples/closure.csv 12 audit12
node --test verify.mjs
```

The output directory must be new. For the browser, serve this directory with `python3 -m http.server 8000 --bind 127.0.0.1` and open [localhost](http://127.0.0.1:8000/). To serve just the web files, use `python3 release.py --site public/ratebands` and serve `public` as the document root. Use HTTP locally or HTTPS on a host. The browser loads packaged examples once and processes imported data locally.

## Input and audit trail

```csv
period,low,base,high
0,-100,-100,-100
1,230,230,230
2,-132.2,-132,-131.7
```

* Period 0 is today. Use consecutive periods up to 60, one consistent unit of money and low ≤ base ≤ high. Repeat a known amount in all three columns. Use plain decimal text with up to six places and absolute amounts ≤ 999999999999. Use a leading zero for fractions. Omit grouping, plus signs, quotes, spaces and exponent notation. UTF-8 CSV up to 8192 bytes.
* Enter a **percentage per period**, e.g. 12 for 12%. Entered rates and chart bounds must exceed −100% and be at most 1000000%. Root isolation extends to every finite rate above −100%, subject to the [work limits](REPORT.md).
* Keep `flows.csv`, `roots.csv`, `bands.csv` and `audit.json` together. The fractions in the CSV files are **unit rates**, e.g. 1/10 means 10%. Import as text in spreadsheets to preserve fractions. The JSON includes exact NPV and the extra amount affordable at the final period. A negative margin gives the shortfall at that date.
* To check the files, repeat the original percentage spelling and use the trusted input CSV with `check`. The command recomputes each file byte for byte. Checking against a downloaded flows file alone establishes internal consistency only. Protect these files like the input.

The ranges allow every combination of period amounts. If amounts are linked, the envelope may be too wide. The tool assigns no probabilities and does not model irregular dates, taxes, default or a changing discount rate. Use it to audit assumptions. It cannot select the appropriate cost of capital.

[Technical report and full reproduction](REPORT.md) · [Acceptance criteria](ACCEPTANCE.md) · [Auction data](DATA.md)

**Rights.** No separate software licence is granted. Source facts and links are described in DATA.md. No third-party software, fonts or graphics are bundled.

---

## 简体中文

今天投入 100，下期收到 230，末期支付 132 的关停费用。折现率为 10% 和 20% 时净现值都等于零。只找到第一个内部收益率，容易漏掉项目再次转负的位置。

RateBands 用整数运算找出等间隔现金流的全部有限盈亏平衡点，标明重数、零点处和各开区间的净现值符号。打开默认模拟案例，把每期折现率从 12% 调到 15%。12% 时基准净现值为 0.127551，下限为 −0.031888。15% 时所有允许的现金流组合都为正。试试“重根”案例，观察曲线接触零线后折返。

* 使用 Node.js 24.22.3 执行 `node cli.mjs demo`。2024 年 11 月美国十年期国债的半年收益率约为 2.1735%，乘二得到名义年收益率 4.347%，与[公告](DATA.md)吻合。上方命令可复现关停案例并验证下载文件。
* 在源码目录运行 `python3 -m http.server 8000 --bind 127.0.0.1`，打开 [本机网页](http://127.0.0.1:8000/)，点击右上角“简体中文”。导入文件只在浏览器中处理。曲线为采样图，改变窗口不改变求根范围。展开零点可查看精确有理数界限。
* 按上方 CSV 填写第 0 至最多第 60 期的净额。支付为负，收款为正，下限 ≤ 基准 ≤ 上限，确定金额填三次。UTF-8 文件最多 8192 字节，金额绝对值不超过 999999999999，最多六位小数。输入利率用每期百分数，12 表示 12%。导出分数 1/10 表示 10%。末期余量为负表示到期缺口。
* 保存三份 CSV 和一份 JSON。用可信原始输入及完全相同的折现率文本运行 `check`，可逐字节核对四份文件。运行 `node --test verify.mjs` 执行核心测试。详见[技术报告与复现步骤](REPORT.md)。
* 上下限允许各期独立取值，若现金流相互约束，范围可能偏宽。没有概率假设，不适用于不规则日期、浮动折现率、税务或违约模型。超过计算上限会明确报错。软件未另行授予许可，数据出处见 DATA.md。
