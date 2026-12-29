# Sense8 Rev B 换型验收

这块 38.1 × 25.4 mm 双层板用于验证工程改版。使用嘉立创 EDA 专业版 4.1.128 从系统库放置 14 个器件，按引脚接入 11 个网络，由 PCB 编辑器导入、放置和布线。全板有 119 段走线、2 个过孔。未打样，未做电气、固件、温升或装配验证。

![从导出的 Gerber 和钻孔叠绘的板图](../evidence/sense8.png)

## 供电和接口

- J1 是六针电源型 USB-C，CC1 和 CC2 各用 5.1 kΩ 下拉。U2 为 XC6206P332MR，输入和输出各有 1 µF，U1 旁有 100 nF 去耦。
- 设计使用 3.3 V，按 1 MHz 评估主控。更换后最低供电电压上升，需复核低压检测、固件配置与编程器的目标芯片签名。
- J2 为 2 mm 四针传感器接口，1 至 4 脚依次为 GND、V33、SDA、SCL。R4 和 R5 各为 4.7 kΩ 上拉。
- J3 依次为 SDA/MOSI、MISO、SCL/SCK、RST，J4 依次为 GND、V33、PB3、PB4。J3 不是标准 2×3 ISP 插座。编程须共地并确认 3.3 V 电平，传感器与编程共用信号，须评估总线争用。
- J1 外壳轮廓越过板边，需结合实物和外壳复核插接空间。电路无 PD 协议控制器。

## 支持范围

| 位号 | 原器件 | 候选器件 | 限制 |
|---|---|---|---|
| U1 | [ATTINY45V-10SUR](https://www.lcsc.com/product-detail/C2057248.html) | [ATTINY85-20SU](https://www.lcsc.com/product-detail/C31540447.html) | 同一 SOIC-8 库封装。按 [Microchip 数据手册](https://ww1.microchip.com/downloads/en/DeviceDoc/atmel-2586-avr-8-bit-microcontroller-attiny25-attiny45-attiny85_datasheet.pdf#page=2) 核对 PB5、PB3、PB4、GND、PB0、PB1、PB2、VCC |
| J2 | [HC-PH-4A-P-K-10](https://www.lcsc.com/product-detail/C7473089.html) | [HC-PH-4A-L-K-10](https://www.lcsc.com/product-detail/C7473083.html) | 1×4，2 mm，库中额定电流 2 A，保持四根线的引脚号和网络 |

每次只允许在独立原版副本上执行一个动作。工程目录 SHA-256 必须为 `cd34cfb8ee71b969beebed39df613eaf794b026d3f25edf33c8beebcf8deacac`。禁止为其他工程替换白名单摘要。原生 PCB 同步可能重建目标图元，复验用两侧 UID、库器件、封装、坐标与逐脚网络识别目标。目标图元的库属性允许更新，所有非目标器件都要比对。原生同步用强制模式，故写回只在固定测试副本上启用。未实现任意器件和任意工程的自动换型。

## 运行

把随本地交付提供的 ECO-Guard-Sense8.zip 解压到仓库旁边。以下命令在仓库根目录执行，解压后应有与仓库并列的 Sense8 目录。不要直接使用客户端打开基线，先复制一份用于查看。换型需客户端能检索系统库。

```powershell
$board = '../Sense8/Sense8 Rev B.eprj3'
node eco.mjs demo --project $board --fixture mcu
node eco.mjs demo --project $board --fixture connector
node eco.mjs preview --project $board --intent examples/mcu.json
```

前两项是固定样板回归。第三项只预览，确认后用 README 中的 apply、verify、restore 步骤。严禁向模型提供任意换型写权限。自然语言模型只生成原有三类动作，Sense8 使用仓库内明确的换型清单。

## 实测中暴露的问题

1. 初版 U1 从 C62689 换到 C89852，原生接口因符号外框宽度从 500 变为 220 而拒绝。保留拒绝结果，没有放宽容差。
2. Rev B 改用上述两颗 MCU。原生替换成功后引脚端点从 X=195、765 变成 200、760，八条网络变空。执行器核对原短线 ID、坐标、网络和引脚号，仅在预期的 5 单位偏移时按原网名重建短线。坐标单位为原理图画布单位。其他变化导致失败隔离。
3. 调整标注后，全量同步曾把 U1 位号字号从 40 改回库默认 45，原生检查依旧通过。新增几何比较捕获该变化。同步前读原字号，同步后恢复，再关会话重开比对。

4. 同网焊盘也可能发生重叠。初次导出的 C3 与 U1 顶层钢网开口包围盒交叠约 0.21 mm。调整 C3 和 C1 的位置后重新布线，再检查改前和改后的 GTP、GTS 文件。最终样板未检出包围盒相交。

## 独立复核制造图层

默认 Node 流程验证压缩包和图层清单。附加工具读取导出的制造文件，对板框范围外留边，以固定每毫米 80 像素分别渲染顶底铜、顶底阻焊、顶层钢网、顶底丝印、板框和两个钻孔文件，核对图元数并逐像素比较。辅助说明层、钻孔示意图不参与。下列命令需要 Python，建议使用独立虚拟环境。

```powershell
python -m pip install gerbonara==1.6.3 resvg-py==0.6.0 Pillow
python tools/check_layers.py RUN_DIR NEW_OUTPUT_DIR
```

返回 2 意味着发现改版差异，返回 3 表示顶层钢网或阻焊开口包围盒相交。包围盒检查属于保守筛查，未覆盖所有制造约束。比较结果只适用于指定范围、分辨率和解析器，不证明全部矢量几何等价。原始钻孔文件有 G90 位置的解析提示，详情保留在 comparison.json。制造前仍须人工检查。
