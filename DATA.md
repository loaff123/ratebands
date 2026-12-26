# Treasury auction checks

The ten-year note auctioned on 5 November 2024 cost 99.220075 per 100 of face value. The purchaser receives 2.125 every half year for 20 periods, plus 100 at maturity. Solving from that price gives a half-year rate of about 2.1735%. Doubling this rate gives the published 4.347% nominal annual yield to its displayed precision.

## Source records

Each link below opens a Bureau of the Fiscal Service **Treasury Auction Results** release. The local identifiers encode tenor in years and auction date. In [auctions.json](examples/auctions.json), coupon is the fixed annual interest rate and yield is the auction high yield, both in percentage points. Price is dollars per 100 of principal. Fractional coupons are converted to exact decimal strings.

| Result | Issue | Maturity | Coupon % | Price | High yield % |
|---|---|---|---:|---:|---:|
| [T10-20241105](https://www.treasurydirect.gov/instit/annceresult/press/preanre/2024/R_20241105_2.pdf) | 2024-11-15 | 2034-11-15 | 4.25 | 99.220075 | 4.347 |
| [T3-20241104](https://www.treasurydirect.gov/instit/annceresult/press/preanre/2024/R_20241104_3.pdf) | 2024-11-15 | 2027-11-15 | 4.125 | 99.924574 | 4.152 |
| [T30-20241106](https://www.treasurydirect.gov/instit/annceresult/press/preanre/2024/R_20241106_2.pdf) | 2024-11-15 | 2054-11-15 | 4.5 | 98.253773 | 4.608 |
| [T2-20240723](https://www.treasurydirect.gov/instit/annceresult/press/preanre/2024/R_20240723_2.pdf) | 2024-07-31 | 2026-07-31 | 4.375 | 99.888261 | 4.434 |
| [T5-20240724](https://www.treasurydirect.gov/instit/annceresult/press/preanre/2024/R_20240724_3.pdf) | 2024-07-31 | 2029-07-31 | 4 | 99.458270 | 4.121 |
| [T7-20240725](https://www.treasurydirect.gov/instit/annceresult/press/preanre/2024/R_20240725_3.pdf) | 2024-07-31 | 2031-07-31 | 4.125 | 99.777306 | 4.162 |
| [T2-20220124](https://www.treasurydirect.gov/instit/annceresult/press/preanre/2022/R_20220124_3.pdf) | 2022-01-31 | 2024-01-31 | 0.875 | 99.772818 | 0.990 |
| [T10-20200512](https://www.treasurydirect.gov/instit/annceresult/press/preanre/2020/R_20200512_3.pdf) | 2020-05-15 | 2030-05-15 | 0.625 | 99.276869 | 0.700 |
| [T30-20200513](https://www.treasurydirect.gov/instit/annceresult/press/preanre/2020/R_20200513_3.pdf) | 2020-05-15 | 2050-05-15 | 1.25 | 97.734134 | 1.342 |

These nine examples were chosen for a mix of yields and maturities. For each release, the original issue, issue and dated dates coincide and the accrued interest field says none. Each issue matures on the corresponding anniversary with regular January/July or May/November coupon dates. The model uses equal contractual half-year periods. It ignores shifts of payment dates for holidays or weekends. Reopenings, short or long initial periods, accrued interest, bills, inflation adjustments, floating rates, transaction costs and taxes are outside these checks.

[Treasury notes](https://treasurydirect.gov/marketable-securities/treasury-notes/) and [Treasury bonds](https://treasurydirect.gov/marketable-securities/treasury-bonds/) pay interest every six months. See the [Treasury auction rules, 31 CFR Part 356, Appendix B, pp. 29–30 of the PDF](https://treasurydirect.gov/files/laws-and-regulations/auction-regulations-uoc/31-cfr-part-356.pdf#page=29) for price per 100 and semiannual yield conventions.

## Independent reproduction

From the project directory with Python 3.12, run the offline check using only the standard library.

```sh
python3 -I -B check-auctions.py | cmp - evidence/auctions.json
```

Given face value 100, annual coupon percentage C, nominal annual yield percentage Y and N half-year periods, define q = 1 / (1 + Y/200). Price equals 100 × q^N plus (C/2) × the sum of q^t from t = 1 to N. At issue the cash flow is negative price. All later cash flows are positive, so present value decreases strictly as yield increases. Each example has exactly one admissible rate. These cases test the conventional path only.

The [reference script](check-auctions.py) checks dates, tenor and source URL consistency. It bisects the annual yield between 0% and 100% at 60-digit decimal precision for 150 steps. It checks absolute error below 0.001 percentage points, matches the published yield at three decimals and independently reprices each issue at that published yield to six decimals. Rounding the original price causes tiny differences when solving backward. The [recorded run](evidence/auctions.json) also rejects five damaged rows. All source facts were checked against the linked releases during preparation. The offline script verifies internal consistency without fetching or authenticating those releases.

## Rights

The dataset contains numerical facts and dates extracted from official US Treasury releases. US federal government works are generally in the public domain in the United States under [17 USC §105](https://uscode.house.gov/us/usc/t17/s105/). The dataset omits agency logos, security identifiers and third-party material. No endorsement is implied. This status concerns the source facts and government works only.
