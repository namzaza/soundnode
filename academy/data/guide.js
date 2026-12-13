/* สถาบันนักรังสรรค์ — คู่มือทั่วไป (ไทย / อังกฤษ)
 *
 * รูปแบบข้อความ (อ่านโดย js/render.js)
 *   ## หัวข้อ   ### หัวข้อย่อย   - รายการ   1. ขั้นตอน   | ตาราง |   > เกร็ด   !> คำเตือน
 *   **หนา**  `โค้ด`  {{Ctrl+S}} = แป้นพิมพ์  [[osc]] = ป้ายโหนด  [ข้อความ](#/guide/wires) = ลิงก์ในเว็บนี้
 *   ```graph … ``` = วาดกราฟ   @try beats = ปุ่มเปิดการทดลองในแอป
 */
window.AC_GUIDE = [
{
  th: 'เริ่มต้น', en: 'Getting started',
  pages: [
{
  id: 'start',
  th: { t: 'SoundNode คืออะไร', d: 'ห้องแล็บเสียงที่ต่อกล่องแทนการเขียนโค้ด', b: `
SoundNode คือห้องทดลองเรื่องเสียงในเบราว์เซอร์ คุณวาง **โหนด** (กล่องที่มีหน้าที่หนึ่งอย่าง) ลงบนพื้นที่กราฟ แล้วลากเส้นต่อกัน แค่นี้ก็ได้ระบบเสียงที่ทำงานจริง ไม่ต้องเขียนโค้ดสักบรรทัด

กราฟที่เล็กที่สุดที่มีเสียงใช้แค่สองโหนด: ตัวหนึ่งสร้างคลื่น อีกตัวส่งออกลำโพง

\`\`\`graph
osc o 0 0
speaker s 330 20
o.a0 > s.a0
\`\`\`

## ทำอะไรได้บ้าง
- **ทดลองฟิสิกส์ของเสียง** เช่น บีตส์ การแทรกสอด ดอปเพลอร์ คลื่นนิ่ง แล้วเห็นและได้ยินผลพร้อมกัน
- **วิเคราะห์เสียงจริง** จากไมโครโฟนหรือไฟล์เพลง ดูรูปคลื่น สเปกตรัม และชื่อโน้ต
- **สร้างแอปและเกมเสียง** ที่มีปุ่ม แถบเลื่อน และกติกาของตัวเอง แล้วส่งให้เพื่อนเปิดได้
- **คุมบอร์ด Arduino และ ESP32** ด้วยโหนด ไม่ต้องเขียนโค้ด

## เปิดใช้งาน
1. เปิด [SoundNode](../) ด้วย Chrome หรือ Edge (แนะนำ เพราะใช้ได้ครบทุกฟังก์ชัน)
2. เลือกการทดลองจากแผงซ้าย หรือกด {{1}} ถึง {{0}}
3. กด **▶ รัน** หรือแป้น {{Space}}

> ยังไม่รู้จะเริ่มตรงไหน ไปที่บทเรียน [เสียงแรกของคุณ](#/learn/first-sound) ใช้เวลาราว 3 นาที
` },
  en: { t: 'What is SoundNode?', d: 'A sound lab where you connect boxes instead of writing code', b: `
SoundNode is a sound laboratory in your browser. You place **nodes** (boxes that each do one job) on a graph and draw wires between them. That is enough to build a working sound system, without a single line of code.

The smallest graph that makes sound needs only two nodes: one creates a wave, the other sends it to your speakers.

\`\`\`graph
osc o 0 0
speaker s 330 20
o.a0 > s.a0
\`\`\`

## What can you do with it?
- **Experiment with the physics of sound**: beats, interference, the Doppler effect and standing waves, seen and heard at the same time
- **Analyze real sound** from a microphone or a music file: waveform, spectrum and note names
- **Build sound apps and games** with your own buttons, sliders and rules, and send them to friends
- **Control Arduino and ESP32 boards** with nodes instead of code

## Open it
1. Open [SoundNode](../) in Chrome or Edge (recommended, because every feature works there)
2. Pick an experiment in the left panel, or press {{1}} to {{0}}
3. Press **▶ รัน** (Run) or the {{Space}} key

> The app itself is in Thai. Here, every button and node is shown with its Thai name, so you can find it on the screen.

> Not sure where to begin? Try the lesson [Your first sound](#/learn/first-sound). It takes about 3 minutes.
` },
},
{
  id: 'screen',
  th: { t: 'รู้จักหน้าจอ', d: 'ห้าส่วนที่ใช้ทุกวัน', b: `
@screen

| ส่วน | ใช้ทำอะไร |
|---|---|
| **1 แถบบน** | เมนู ☰ แท็บไฟล์ และปุ่ม **▶ รัน / ■ หยุด** |
| **2 แผงซ้าย** | การทดลองสำเร็จรูป และคลังโหนดแยกตามหมวด |
| **3 พื้นที่กราฟ** | วางโหนดและลากเส้นต่อกัน |
| **4 แผงขวา** | คำอธิบายการทดลอง บันทึก (Log) และจอภาพสด |
| **5 แถบเครื่องมือล่าง** | พอดีจอ ค้นหาโหนด ตัวแปร เลิกทำ บันทึก ส่งออก |

## เพิ่มโหนด
มีสามทาง เลือกที่ถนัดได้เลย
- **ลากจากแผงซ้าย** มาวางบนกราฟ หรือคลิกเพื่อวางกลางจอ
- **คลิกขวา** ที่พื้นที่ว่าง แล้วพิมพ์ชื่อโหนดในช่องค้นหา กด {{Enter}} เพื่อวางตัวแรกที่พบ
- **ลากเส้นออกจากจุดเชื่อม** แล้วปล่อยในที่ว่าง เมนูจะแสดงเฉพาะโหนดที่ต่อได้

## เลื่อนและซูม
- หมุนล้อเมาส์ = ซูม
- คลิกขวาค้างแล้วลาก หรือลากด้วยปุ่มกลางเมาส์ = เลื่อนมุมมอง
- ลากบนพื้นที่ว่าง = กรอบเลือกหลายโหนด

## ไม่รู้ว่าโหนดทำอะไร
ชี้ที่หัวโหนดแล้วกดปุ่ม **?** จะมีการ์ดบอกหน้าที่และวิธีใช้ หรือค้นหาชื่อโหนดในเว็บนี้ด้วยแป้น {{/}}
` },
  en: { t: 'A tour of the screen', d: 'Five areas you will use every day', b: `
@screen

| Area | What it is for |
|---|---|
| **1 Top bar** | The ☰ menu, file tabs, and the **▶ รัน / ■ หยุด** (Run / Stop) button |
| **2 Left panel** | Ready-made experiments, and the node library by category |
| **3 Graph area** | Where you place nodes and connect them |
| **4 Right panel** | Explanation of the experiment, the Log, and live screens |
| **5 Bottom toolbar** | Fit to screen, find nodes, variables, undo, save, export |

## Add a node
Three ways; use whichever you like.
- **Drag it from the left panel** onto the graph, or click it to drop it in the middle
- **Right-click** an empty spot and type in the search box, then press {{Enter}} to place the first match
- **Pull a wire out of a port** and let go in an empty spot. The menu shows only nodes that fit

## Move and zoom
- Mouse wheel = zoom
- Hold the right button and drag, or drag with the middle button = move the view
- Drag on an empty spot = select several nodes with a box

## What does this node do?
Point at the node header and press **?** to see a card with its purpose and instructions. You can also search for it on this site with the {{/}} key.
` },
},
{
  id: 'wires',
  th: { t: 'เส้นสามชนิด', d: 'เสียง ค่า และลำดับงาน เดินคนละเส้น', b: `
ทุกอย่างใน SoundNode เดินทางด้วยเส้นสามชนิด ดูรูปร่างของจุดเชื่อมก็รู้ทันทีว่าเป็นเส้นอะไร

@wires

## ● เส้นเสียง
พาเสียงจากโหนดหนึ่งไปอีกโหนดหนึ่งตลอดเวลา เริ่มที่แหล่งเสียง จบที่ลำโพง

\`\`\`graph
osc o 0 0
gain g 300 30
speaker s 600 20
o.a0 > g.a0
g.a0 > s.a0
\`\`\`

## ◆ เส้นค่า
พาตัวเลข ข้อความ หรือรายการ ไปใส่ในช่องของโหนดอื่น ช่องที่มีจุด ◆ ข้างหน้าคือช่องที่รับเส้นค่าได้ ช่องที่ต่อเส้นแล้วจะใช้ค่าจากเส้นแทนค่าที่ตั้งไว้

\`\`\`graph
lfo l 0 30
osc o 330 0
l.v0 > o.freq
\`\`\`

## ▶ เส้นขาว (ลำดับงาน)
บอกว่า “เมื่อไรต้องทำอะไร” เริ่มที่โหนดอีเวนต์สีชมพู แล้วเดินไปทีละโหนดตามเส้น

\`\`\`graph
ev_button b 0 20
play p 300 0
speaker s 600 40
b.x0 > p.x0
p.a0 > s.a0
\`\`\`

> จำง่าย ๆ: **เสียงไหลตลอด ค่าเปลี่ยนได้ตลอด แต่งานทำเมื่อเส้นขาวมาถึงเท่านั้น**

## ต่อและลบเส้น
- ลากจากจุดด้านขวาของโหนดหนึ่ง ไปยังจุดด้านซ้ายของอีกโหนดหนึ่ง
- คลิกขวาที่เส้น แล้วเลือกลบเส้น
- เปิด **แสดงการไหล** (แป้น {{L}}) เพื่อดูว่าตอนนี้มีอะไรวิ่งอยู่ในเส้นไหน
` },
  en: { t: 'Three kinds of wires', d: 'Sound, values and order of work each travel separately', b: `
Everything in SoundNode travels through three kinds of wires. The shape of a port tells you at a glance which kind it is.

@wires

## ● Audio wires
Carry sound from node to node all the time. They start at a sound source and end at a speaker.

\`\`\`graph
osc o 0 0
gain g 300 30
speaker s 600 20
o.a0 > g.a0
g.a0 > s.a0
\`\`\`

## ◆ Value wires
Carry a number, text or list into a box on another node. A box with ◆ in front of it accepts a value wire. Once connected, the box uses the value from the wire instead of the one you set.

\`\`\`graph
lfo l 0 30
osc o 330 0
l.v0 > o.freq
\`\`\`

## ▶ White wires (order of work)
Say “when to do what”. They start at a pink event node and go through the nodes one by one.

\`\`\`graph
ev_button b 0 20
play p 300 0
speaker s 600 40
b.x0 > p.x0
p.a0 > s.a0
\`\`\`

> Easy to remember: **sound always flows, values can always change, but work happens only when a white wire arrives.**

## Connect and remove
- Drag from a port on the right side of one node to a port on the left side of another
- Right-click a wire and choose delete
- Turn on **แสดงการไหล** (Show flow, key {{L}}) to see what is moving through each wire right now
` },
},
{
  id: 'run',
  th: { t: 'รันและหยุด', d: 'แก้กราฟตอนหยุด ฟังผลตอนรัน', b: `
ปุ่ม **▶ รัน / ■ หยุด** อยู่แถบบน ปุ่มลัดคือ {{Space}}

| สถานะ | เกิดอะไรขึ้น |
|---|---|
| **■ หยุดอยู่** | ไม่มีอะไรทำงานเลย ทั้งเสียง อีเวนต์ ตัวจับเวลา และไมโครโฟน แก้กราฟได้เต็มที่ |
| **▶ รันอยู่** | เริ่มจาก [[ev_start]] ตัวจับเวลาและเพลงเริ่มจากต้น ปรับค่าไปพร้อมกับฟังได้ |

- เปิดไฟล์ทุกครั้ง จะเริ่มที่สถานะหยุดเสมอ
- **ค่าตัวแปรไม่ถูกรีเซ็ต** ตอนกดรันใหม่ อยากให้เริ่มที่ค่าเดิมทุกครั้ง ให้ต่อ [[ev_start]] เข้า [[setvar]]
- แต่ละไฟล์รันและหยุดแยกกัน ถ้าต้องการทั้งหมดพร้อมกัน ใช้ ☰ → **รันทุกไฟล์ที่เปิดอยู่**

> แท็บที่มีไฟเขียวคือไฟล์ที่กำลังรันอยู่ มีได้หลายไฟล์พร้อมกัน
` },
  en: { t: 'Run and stop', d: 'Edit while stopped, listen while running', b: `
The **▶ รัน / ■ หยุด** (Run / Stop) button is on the top bar. Its shortcut is {{Space}}.

| State | What happens |
|---|---|
| **■ Stopped** | Nothing works at all: no sound, events, timers or microphone. Edit freely |
| **▶ Running** | Starts from [[ev_start]]. Timers and music start from the beginning. You can change values while listening |

- A file always opens in the stopped state
- **Variables are not reset** when you press Run again. To begin with the same value every time, connect [[ev_start]] to [[setvar]]
- Every file runs and stops on its own. To start them all, use ☰ → **รันทุกไฟล์ที่เปิดอยู่** (Run all open files)

> A green light on a tab means that file is running. Several files can run at the same time.
` },
},
{
  id: 'shortcuts',
  th: { t: 'ปุ่มลัด', d: 'แป้นที่ช่วยให้ทำงานเร็วขึ้น', b: `
## ใช้บ่อย
| แป้น | ทำอะไร |
|---|---|
| {{Space}} | รัน / หยุด |
| {{Ctrl+S}} | บันทึกไฟล์ |
| {{Ctrl+Z}} {{Ctrl+Y}} | เลิกทำ / ทำซ้ำ |
| {{Ctrl+F}} | ค้นหาโหนดในกราฟ |
| {{V}} | หน้าต่างตัวแปร |
| {{L}} | แสดงการไหลในเส้น |
| {{R}} | อัดเสียงเป็น WAV |
| {{P}} | รายงานการทดลอง (PDF) |
| {{1}} – {{0}} | เปิดการทดลองสำเร็จรูป 10 แบบแรก |

## แก้ไขโหนด
| แป้น | ทำอะไร |
|---|---|
| {{Ctrl+A}} | เลือกทุกโหนด |
| {{Shift}} + คลิก | เลือกเพิ่มหรือเอาออก |
| {{Ctrl+C}} {{Ctrl+V}} | คัดลอก / วางที่ตำแหน่งเมาส์ |
| {{Ctrl+D}} | ทำสำเนา |
| {{Delete}} | ลบ |

## พื้นที่ทำงาน
| แป้น | ทำอะไร |
|---|---|
| {{[}} {{]}} | ซ่อนหรือแสดงแผงซ้าย / แผงขวา |
| {{\\}} | ซ่อนหรือแสดงทั้งสองแผง |
| {{Ctrl+O}} | เปิดไฟล์ |
| {{Ctrl+Shift+S}} | บันทึกทั้งโปรเจกต์ |

> แป้นที่ใช้กับ [[ev_key]] จะทำงานตามโหนดแทนปุ่มลัดเดิม
` },
  en: { t: 'Keyboard shortcuts', d: 'Keys that make you faster', b: `
## Most used
| Key | What it does |
|---|---|
| {{Space}} | Run / stop |
| {{Ctrl+S}} | Save the file |
| {{Ctrl+Z}} {{Ctrl+Y}} | Undo / redo |
| {{Ctrl+F}} | Find a node in the graph |
| {{V}} | Variable window |
| {{L}} | Show what flows through the wires |
| {{R}} | Record the sound as WAV |
| {{P}} | Experiment report (PDF) |
| {{1}} – {{0}} | Open one of the first 10 experiments |

## Editing nodes
| Key | What it does |
|---|---|
| {{Ctrl+A}} | Select every node |
| {{Shift}} + click | Add to or remove from the selection |
| {{Ctrl+C}} {{Ctrl+V}} | Copy / paste at the mouse position |
| {{Ctrl+D}} | Duplicate |
| {{Delete}} | Delete |

## Workspace
| Key | What it does |
|---|---|
| {{[}} {{]}} | Hide or show the left / right panel |
| {{\\}} | Hide or show both panels |
| {{Ctrl+O}} | Open a file |
| {{Ctrl+Shift+S}} | Save the whole project |

> A key used by [[ev_key]] runs that node instead of its original shortcut.
` },
},
  ],
},
{
  th: 'ข้อมูลในกราฟ', en: 'Data in a graph',
  pages: [
{
  id: 'types',
  th: { t: 'ประเภทข้อมูล', d: 'สีของจุด ◆ บอกว่าเส้นนั้นพาข้อมูลแบบไหน', b: `
@types

## กฎการต่อ
- ต่อได้เฉพาะ **ประเภทเดียวกัน** ดูจากสีของจุด
- ข้อยกเว้นเดียว: จำนวนเต็มต่อเข้าช่องทศนิยมได้ตรง ๆ เพราะค่าไม่หาย
- จุดที่ขอบเป็น **เส้นประ** รับได้ทุกประเภท
- จุด **สี่เหลี่ยมไม่เอียง** คือรายการ (หลายค่าเรียงกัน)

## ต่อต่างประเภท
ลากเส้นไปได้เลย แอปจะแทรก [[convert]] ให้ตรงกลาง แล้วคุณเลือกได้ว่าจะแปลงแบบไหน

\`\`\`graph
random r 0 30
convert c 320 0
printstr p 640 0
r.v0 > c.x
c.v0 > p.x
\`\`\`

> เส้นประสีแดงแปลว่าประเภทไม่ตรงกัน เส้นนั้นจะไม่ส่งค่า มักมาจากไฟล์รุ่นเก่า ให้ลบแล้วลากใหม่
` },
  en: { t: 'Data types', d: 'The color of a ◆ port shows what its wire carries', b: `
@types

## Connection rules
- Only **the same type** can be connected. Look at the color of the port
- One exception: an integer can go straight into a float box, because nothing is lost
- A port with a **dashed** border accepts any type
- An **upright square** port is a list (several values in a row)

## Connecting different types
Just draw the wire. The app inserts [[convert]] in the middle, and you choose how to convert.

\`\`\`graph
random r 0 30
convert c 320 0
printstr p 640 0
r.v0 > c.x
c.v0 > p.x
\`\`\`

> A red dashed wire means the types do not match, and it carries nothing. It usually comes from an older file: delete it and draw it again.
` },
},
{
  id: 'variables',
  th: { t: 'ตัวแปร', d: 'ที่เก็บค่าไว้ใช้ซ้ำ', b: `
ตัวแปรเหมือนกล่องที่มีชื่อ เก็บค่าไว้หนึ่งค่า แล้วหยิบมาใช้จากโหนดไหนก็ได้ เช่น คะแนน ความดัง หรือจำนวนครั้งที่กด

| ชนิด | เขียนค่า | อ่านค่า | เก็บลงไฟล์ |
|---|---|---|---|
| **ตัวแปรกราฟ** | [[setvar]] [[addvar]] | [[getvar]] | เก็บ |
| **ตัวแปรเฉพาะที่** | [[setlocal]] | [[getlocal]] | ไม่เก็บ ใช้ชั่วคราวตอนรัน |

## สร้างตัวแปร
1. กด {{V}} เพื่อเปิดหน้าต่างตัวแปร
2. กด **+ เพิ่ม** แล้วตั้งชื่อ
3. กด **⚙** ถ้าต้องการเลือกชนิด ตั้งค่าต่ำสุด สูงสุด หรือหน่วย

หรือเลือก **＋ สร้างตัวแปรใหม่** จากช่องเลือกในโหนดได้ทันที

## ตัวอย่าง: นับจำนวนครั้งที่กด
\`\`\`graph
ev_button b 0 20
addvar a 300 0
ev_var v 0 210
printstr p 300 190
b.x0 > a.x0
v.x0 > p.x0
v.v1 > p.x
\`\`\`

[[addvar]] เพิ่มค่าทีละ 1 เมื่อค่าเปลี่ยน [[ev_var]] จะทำงานเองโดยไม่ต้องลากเส้นหากัน

> โหนดขึ้นสีแดงว่า “ไม่พบตัวแปร” แปลว่าชื่อในโหนดไม่ตรงกับตัวแปรที่มี ตรวจตัวสะกดและช่องว่าง
` },
  en: { t: 'Variables', d: 'A place to keep a value and use it again', b: `
A variable is like a box with a name. It keeps one value that any node can use: a score, a volume, or how many times a button was pressed.

| Kind | Write | Read | Saved in the file |
|---|---|---|---|
| **Graph variable** | [[setvar]] [[addvar]] | [[getvar]] | Yes |
| **Local variable** | [[setlocal]] | [[getlocal]] | No, only while running |

## Create a variable
1. Press {{V}} to open the variable window
2. Press **+ เพิ่ม** (Add) and type a name
3. Press **⚙** to choose a type or set a minimum, maximum or unit

You can also choose **＋ สร้างตัวแปรใหม่** (New variable) right inside a node.

## Example: count button presses
\`\`\`graph
ev_button b 0 20
addvar a 300 0
ev_var v 0 210
printstr p 300 190
b.x0 > a.x0
v.x0 > p.x0
v.v1 > p.x
\`\`\`

[[addvar]] adds 1 each time. When the value changes, [[ev_var]] runs by itself, with no wire between the two groups.

> A red node saying “ไม่พบตัวแปร” (variable not found) means the name in the node does not match an existing variable. Check the spelling and spaces.
` },
},
{
  id: 'lists',
  th: { t: 'รายการ', d: 'หลายค่าเรียงกันในตัวแปรเดียว', b: `
รายการเก็บหลายค่าเรียงกัน แต่ละค่ามีเลขประจำตัวเรียกว่า **ID** ซึ่ง **เริ่มนับจาก 0**

| ID | 0 | 1 | 2 | 3 |
|---|---|---|---|---|
| ค่า | 261.63 | 293.67 | 329.63 | 349.23 |

รายการนี้มี 4 ค่า ค่าสุดท้ายจึงอยู่ที่ ID 3

## เลือกโหนดให้ตรงงาน
| อยากทำ | ใช้โหนด |
|---|---|
| สร้างรายการจากหลายค่า | [[list_make]] |
| หยิบค่าที่ ID หนึ่ง | [[list_get]] |
| นับว่ามีกี่ค่า | [[list_len]] |
| เช็กว่ามีค่านี้ไหม | [[list_has]] |
| หาว่าค่านี้อยู่ ID ไหน | [[list_find]] |
| เพิ่ม แก้ ลบ ล้าง | [[list_insert]] [[list_set]] [[list_remove]] [[list_clear]] |
| ทำซ้ำกับทุกค่า | [[list_each]] |
| สุ่มหยิบหนึ่งค่า | [[random2]] |

> ใส่ ID เป็น −1 ใน [[list_insert]] เพื่อต่อท้ายรายการ

!> ขอ ID ที่ไม่มีอยู่ เช่น ID 4 ในรายการ 4 ค่า จะไม่ได้ค่ากลับมา ถ้าแก้หรือลบ ID ที่ไม่มี จะมีคำเตือนในบันทึก (Log)
` },
  en: { t: 'Lists', d: 'Several values in a row, in one variable', b: `
A list keeps several values in order. Each value has a number called its **ID**, and **counting starts at 0**.

| ID | 0 | 1 | 2 | 3 |
|---|---|---|---|---|
| Value | 261.63 | 293.67 | 329.63 | 349.23 |

This list has 4 values, so the last one is at ID 3.

## Pick the right node
| I want to | Use |
|---|---|
| Build a list from several values | [[list_make]] |
| Get the value at an ID | [[list_get]] |
| Count the values | [[list_len]] |
| Check whether a value is there | [[list_has]] |
| Find the ID of a value | [[list_find]] |
| Add, change, remove, clear | [[list_insert]] [[list_set]] [[list_remove]] [[list_clear]] |
| Repeat for every value | [[list_each]] |
| Pick one at random | [[random2]] |

> Use ID −1 in [[list_insert]] to add to the end of the list.

!> Asking for an ID that does not exist, such as ID 4 in a list of 4 values, returns nothing. Editing such an ID also writes a warning to the Log.
` },
},
{
  id: 'signals',
  th: { t: 'สัญญาณ', d: 'ให้ส่วนต่าง ๆ คุยกันโดยไม่ต้องลากเส้น', b: `
สัญญาณเหมือนการประกาศเสียงตามสาย โหนดหนึ่ง **ส่ง** ชื่อสัญญาณออกไป ทุกโหนดที่ **รอฟัง** ชื่อเดียวกันจะทำงาน แม้อยู่คนละไฟล์

\`\`\`graph
ev_button b 0 20
signal s 300 0
ev_signal r 0 230
play p 300 210
b.x0 > s.x0
r.x0 > p.x0
r.v0 > p.freq
\`\`\`

## สร้างสัญญาณ
1. เปิด ☰ → **การจัดการสัญญาณของโปรเจกต์** แล้วกด **+ สร้าง**
2. ตั้งชื่อ เช่น \`เล่นโน้ต\`
3. เพิ่มพารามิเตอร์ได้สูงสุด 8 ตัว เช่น ความถี่ แต่ละตัวมีชื่อและประเภท
4. เลือกสัญญาณนี้ทั้งใน [[signal]] และ [[ev_signal]]

## ใช้ตอนไหนดี
- กราฟเริ่มใหญ่ เส้นพันกัน อยากแบ่งเป็นส่วน ๆ
- มีหลายไฟล์ในโปรเจกต์ เช่น ไฟล์เสียงกับไฟล์ควบคุมบอร์ด
- หลายปุ่มต้องทำงานเดียวกัน ให้ทุกปุ่มส่งสัญญาณชื่อเดียว

> ไฟล์ที่รับต้องเปิดอยู่และกำลังรัน ถึงจะได้ยินสัญญาณ
` },
  en: { t: 'Signals', d: 'Let parts talk to each other without wires', b: `
A signal is like an announcement over a loudspeaker. One node **sends** a signal name, and every node **listening** for that name runs, even in another file.

\`\`\`graph
ev_button b 0 20
signal s 300 0
ev_signal r 0 230
play p 300 210
b.x0 > s.x0
r.x0 > p.x0
r.v0 > p.freq
\`\`\`

## Create a signal
1. Open ☰ → **การจัดการสัญญาณของโปรเจกต์** (Project Signals) and press **+ สร้าง** (Create)
2. Give it a name, such as \`play note\`
3. Add up to 8 parameters, such as frequency. Each has a name and a type
4. Choose this signal in both [[signal]] and [[ev_signal]]

## When to use it
- The graph is getting big, the wires are tangled, and you want to split it up
- The project has several files, such as an audio file and a board file
- Several buttons should do the same job: let every button send one signal

> The receiving file must be open and running to hear a signal.
` },
},
{
  id: 'timers',
  th: { t: 'เวลาและตัวจับเวลา', d: 'ทำซ้ำ นับถอยหลัง และบอกเวลา', b: `
## เลือกแบบที่เหมาะ
| อยากทำ | ใช้โหนด |
|---|---|
| ทำซ้ำทุก ๆ กี่วินาที | [[ev_tick]] |
| รอแล้วค่อยทำต่อ | [[wait]] |
| จับเวลาหลายช่วงต่อกัน เช่น ไฟจราจร | [[timer_start]] + [[ev_timer]] |
| หยุดชั่วคราวหรือทำต่อ | [[timer_ctl]] |
| แสดงเวลาที่เหลือ | [[timer_state]] |
| รู้วันและเวลาตอนนี้ | [[ts_now]] |

## ตัวจับเวลาแบบหลายช่วง
[[timer_start]] รับ **รายการวินาที** เช่น \`[10, 3, 8]\` คือ ไฟเขียว 10 วินาที เหลือง 3 วินาที แดง 8 วินาที ทุกครั้งที่ครบหนึ่งช่วง [[ev_timer]] ทำงานและบอกว่าเป็นช่วงที่เท่าไร

\`\`\`graph
ev_start e 0 0
list_make l 0 110
timer_start t 320 20
ev_timer v 660 0
multi m 960 0
e.x0 > t.x0
l.v0 > t.list
v.x0 > m.x0
v.v0 > m.x
\`\`\`

## ประทับเวลา
วันและเวลาในกราฟเก็บเป็น **ประทับเวลา** คือจำนวนวินาทีตั้งแต่ 1 ม.ค. 1970 ตัวเลขดูยาก แต่ลบกันได้ง่าย เช่น เวลาปลายทาง − เวลาตอนนี้ = เหลืออีกกี่วินาที ใช้ [[ts_split]] หรือ [[ts_format]] เพื่ออ่านเป็นเวลาไทย
` },
  en: { t: 'Time and timers', d: 'Repeat, count down and tell the time', b: `
## Choose what fits
| I want to | Use |
|---|---|
| Repeat every few seconds | [[ev_tick]] |
| Wait, then continue | [[wait]] |
| Time several steps in a row, like traffic lights | [[timer_start]] + [[ev_timer]] |
| Pause or resume | [[timer_ctl]] |
| Show the time left | [[timer_state]] |
| Know the current date and time | [[ts_now]] |

## Timers with several steps
[[timer_start]] takes a **list of seconds**. \`[10, 3, 8]\` means green for 10 seconds, yellow for 3 and red for 8. Each time a step ends, [[ev_timer]] runs and tells you which step it was.

\`\`\`graph
ev_start e 0 0
list_make l 0 110
timer_start t 320 20
ev_timer v 660 0
multi m 960 0
e.x0 > t.x0
l.v0 > t.list
v.x0 > m.x0
v.v0 > m.x
\`\`\`

## Timestamps
Dates and times are stored as a **timestamp**: the number of seconds since 1 January 1970. It is hard to read but easy to subtract: target time − current time = seconds left. Use [[ts_split]] or [[ts_format]] to read it as Thailand time.
` },
},
  ],
},
{
  th: 'ทำโปรเจกต์', en: 'Building projects',
  pages: [
{
  id: 'files',
  th: { t: 'ไฟล์และการบันทึก', d: 'แท็บ โปรเจกต์ และนามสกุลไฟล์', b: `
แต่ละแท็บคือหนึ่งไฟล์ กด **+** ที่แถบแท็บเพื่อสร้างไฟล์กราฟ ไฟล์จอ UI หรือไฟล์ควบคุมบอร์ด

| นามสกุล | เก็บอะไร | บันทึกด้วย |
|---|---|---|
| \`.snode\` | กราฟหนึ่งแท็บ | {{Ctrl+S}} |
| \`.snproj\` | ทั้งโปรเจกต์: ทุกแท็บ จอ UI และไฟล์เสียงที่ใช้ | {{Ctrl+Shift+S}} |
| \`.snui\` | จอ UI อย่างเดียว | {{Ctrl+S}} ในหน้าแก้ไข UI |
| \`.snpack\` | เฉพาะรายการที่เลือก | ☰ → นำเข้า / ส่งออกเฉพาะรายการ |

## ควรบันทึกแบบไหน
- งานมีไฟล์เดียวและไม่ใช้เสียงที่อัปโหลดเอง → \`.snode\`
- งานมีหลายแท็บ มีจอ UI หรือมีไฟล์เสียงของตัวเอง → \`.snproj\`

!> ไฟล์ \`.snode\` เก็บแค่ **ชื่อ** ของไฟล์เสียง ถ้าจะส่งให้คนอื่นพร้อมเสียง ให้ใช้ \`.snproj\`

## เปิดไฟล์
กด {{Ctrl+O}} หรือลากไฟล์มาวางบนพื้นที่กราฟ ลากไฟล์เสียง (mp3, wav, ogg, m4a, flac) มาวางก็ได้โหนด [[file]] ทันที

> Chrome และ Edge บนคอมพิวเตอร์บันทึกทับไฟล์เดิมได้ ส่วน Firefox, Safari และมือถือจะดาวน์โหลดไฟล์ใหม่ทุกครั้ง
` },
  en: { t: 'Files and saving', d: 'Tabs, projects and file types', b: `
Every tab is one file. Press **+** on the tab bar to create a graph, a UI screen or a board file.

| Extension | What it keeps | Save with |
|---|---|---|
| \`.snode\` | One graph tab | {{Ctrl+S}} |
| \`.snproj\` | The whole project: every tab, the UI screen and the audio files used | {{Ctrl+Shift+S}} |
| \`.snui\` | Only the UI screen | {{Ctrl+S}} in the UI editor |
| \`.snpack\` | Only the items you pick | ☰ → นำเข้า / ส่งออกเฉพาะรายการ (Import / export selected items) |

## Which one should I use?
- One file, with no audio of your own → \`.snode\`
- Several tabs, a UI screen, or your own audio files → \`.snproj\`

!> A \`.snode\` file keeps only the **name** of an audio file. To send your work together with its sound, use \`.snproj\`.

## Open a file
Press {{Ctrl+O}} or drop a file onto the graph. Dropping an audio file (mp3, wav, ogg, m4a, flac) creates a [[file]] node right away.

> Chrome and Edge on a computer can save over the same file. Firefox, Safari and phones download a new file each time.
` },
},
{
  id: 'ui',
  th: { t: 'ทำหน้าจอของตัวเอง', d: 'ปุ่ม แถบเลื่อน และข้อความที่ผู้ใช้เห็น', b: `
กราฟคือเบื้องหลัง ส่วน **จอ UI** คือสิ่งที่ผู้ใช้เห็นและกด ทำเกม แผงควบคุม หรือแอปทดลองได้โดยไม่ต้องเปิดให้ใครเห็นกราฟ

## ขั้นตอน
1. กด **+** ที่แถบแท็บ → **การจัดการ กลุ่มควบคุม UI**
2. ลากปุ่ม ข้อความ แถบเลื่อน สวิตช์ หรือรูปจาก **คลังองค์ประกอบ** มาวางบนจอ
3. กลับไปไฟล์กราฟ วางโหนดในหมวดกลุ่มควบคุม UI แล้วเลือกชิ้นที่ต้องการ
4. กด **▶ ทดลองใช้** เพื่อลองกดจริง

## ต่อจอกับกราฟ
| อยากให้ | ใช้โหนด |
|---|---|
| กดปุ่มแล้วเกิดอะไรขึ้น | [[ev_ui]] |
| แถบเลื่อนหรือสวิตช์คุมค่าในกราฟ | [[ui_get]] |
| ทำงานตอนผู้ใช้เลื่อนแถบ | [[ev_ui_value]] |
| เปลี่ยนข้อความหรือแถบความคืบหน้า | [[ui_text]] |
| ซ่อนหรือแสดงชิ้นบนจอ | [[ui_state]] |
| เปลี่ยนไปอีกหน้า | [[ui_layout]] |
| เปิดหรือปิดหน้าต่างที่เตรียมไว้ | [[ui_libon]] [[ui_liboff]] |

\`\`\`graph
ui_get g 0 40
osc o 320 0
speaker s 640 20
g.v0 > o.freq
o.a0 > s.a0
\`\`\`

> **ปิด** กับ **ซ่อน** ไม่เหมือนกัน: ปุ่มที่ซ่อนยังกดด้วยปุ่มลัดแป้นพิมพ์ได้ ส่วนปุ่มที่ปิดใช้ไม่ได้เลย
` },
  en: { t: 'Make your own screen', d: 'The buttons, sliders and text your users see', b: `
The graph works behind the scenes. The **UI screen** is what people see and press. Make a game, a control panel or a lab app without showing anyone the graph.

## Steps
1. Press **+** on the tab bar → **การจัดการ กลุ่มควบคุม UI** (UI Control Group Manager)
2. Drag buttons, text, sliders, switches or images from **คลังองค์ประกอบ** (Element library) onto the screen
3. Go back to the graph, place a node from the UI Control Groups section, and choose the item
4. Press **▶ ทดลองใช้** (Try it) and test it for real

## Connect the screen to the graph
| I want | Use |
|---|---|
| Something to happen when a button is pressed | [[ev_ui]] |
| A slider or switch to control a value | [[ui_get]] |
| To run when the user moves a slider | [[ev_ui_value]] |
| To change text or a progress bar | [[ui_text]] |
| To hide or show an item | [[ui_state]] |
| To go to another page | [[ui_layout]] |
| To open or close a prepared window | [[ui_libon]] [[ui_liboff]] |

\`\`\`graph
ui_get g 0 40
osc o 320 0
speaker s 640 20
g.v0 > o.freq
o.a0 > s.a0
\`\`\`

> **Off** and **hidden** are different: a hidden button still works with its keyboard shortcut, while a button that is off does nothing.
` },
},
{
  id: 'macros',
  th: { t: 'จุดเชื่อมผสม', d: 'รวมหลายโหนดเป็นโหนดเดียวที่ใช้ซ้ำได้', b: `
ถ้าคุณต่อโหนดชุดเดิมซ้ำบ่อย ๆ ให้รวมเป็น **จุดเชื่อมผสม** จะได้โหนดใหม่ของตัวเองที่ใช้ได้ทั้งโปรเจกต์

## สร้างจากโหนดที่มี
1. ลากกรอบเลือกโหนดที่ต้องการ
2. คลิกขวา → **◈ รวมเป็นจุดเชื่อมผสม…**
3. ตั้งชื่อ เส้นที่ถูกตัดจะกลายเป็นจุดเชื่อมเข้าและออกให้เอง

## แก้ไขข้างใน
คลิกขวาที่โหนดผสม → **◈ เปิดในตัวจัดการจุดเชื่อม** แก้แล้วโหนดนี้ในทุกไฟล์เปลี่ยนตาม เส้นที่ต่อไว้ยังอยู่

- ปุ่ม **▶ ทดลองยิงจุดเข้า** ช่วยทดสอบโดยไม่ต้องออกจากหน้านี้
- ใส่จุดเชื่อมผสมไว้ในอีกตัวได้ ซ้อนกันสูงสุด 6 ชั้น

> ตั้งหมวดหมู่และคำอธิบายให้โหนดผสมด้วย วันหลังกลับมาจะหาเจอและจำได้ว่าทำอะไร
` },
  en: { t: 'Composite nodes', d: 'Turn several nodes into one you can reuse', b: `
If you keep building the same group of nodes, combine them into a **composite node** (จุดเชื่อมผสม). You get a new node of your own for the whole project.

## Make one from existing nodes
1. Drag a box around the nodes
2. Right-click → **◈ รวมเป็นจุดเชื่อมผสม…** (Combine)
3. Give it a name. Wires that were cut become its input and output ports automatically

## Edit what is inside
Right-click the node → **◈ เปิดในตัวจัดการจุดเชื่อม** (Open in the node manager). Your changes apply to that node in every file, and existing wires stay connected.

- **▶ ทดลองยิงจุดเข้า** (Fire the entry point) lets you test without leaving the page
- A composite node can contain another one, up to 6 levels deep

> Give it a category and a description too. You will find it faster later and remember what it does.
` },
},
{
  id: 'export',
  th: { t: 'ส่งออกและแบ่งปัน', d: 'เสียง ภาพ รายงาน และแอปที่เปิดได้เลย', b: `
กดปุ่ม **⇪** ในแถบเครื่องมือล่าง

| ได้อะไร | เหมาะกับ |
|---|---|
| **เสียง WAV** ({{R}}) | เก็บเสียงที่ออกลำโพง สูงสุด 10 นาที |
| **ภาพกราฟ PNG** | ใส่สไลด์หรือรายงาน |
| **ภาพจอวิเคราะห์ PNG** | รูปคลื่น สเปกตรัม และค่าที่อ่านได้ |
| **รายงาน PDF** ({{P}}) | ส่งครู มีสูตร ภาพ ผลวัด และช่องให้เขียนสรุป |
| **แอป .html** | ส่งให้เพื่อนเปิดได้เลย เห็นเฉพาะจอ UI |

## ส่งออกเป็นแอป
1. ทำ[จอ UI](#/guide/ui) และต่อกับกราฟให้เรียบร้อย
2. กด **🧪 ทดสอบแบบแอป** เพื่อลองแบบที่ผู้ใช้จะเห็นจริง
3. กด **📦 ส่งออกเป็นแอป** ได้ไฟล์ \`.html\` ไฟล์เดียว
4. ส่งไฟล์ให้ใครก็ได้ ดับเบิลคลิกเปิดในเบราว์เซอร์ ไม่ต้องติดตั้งและไม่ต้องต่อเน็ต

> แอปจะมีหน้า “แตะเพื่อเริ่ม” เสมอ เพราะเบราว์เซอร์ให้เล่นเสียงได้หลังผู้ใช้แตะจอเท่านั้น
` },
  en: { t: 'Export and share', d: 'Sound, pictures, reports and apps that just open', b: `
Press the **⇪** button in the bottom toolbar.

| You get | Good for |
|---|---|
| **WAV audio** ({{R}}) | Keeping what comes out of the speaker, up to 10 minutes |
| **Graph picture PNG** | Slides and reports |
| **Analysis screens PNG** | Waveforms, spectra and their readings |
| **PDF report** ({{P}}) | Handing in: formulas, pictures, measurements and space for a conclusion |
| **.html app** | Sending to friends, who see only the UI screen |

## Export as an app
1. Make a [UI screen](#/guide/ui) and connect it to the graph
2. Press **🧪 ทดสอบแบบแอป** (Test as app) to see exactly what users will see
3. Press **📦 ส่งออกเป็นแอป** (Export as app) to get a single \`.html\` file
4. Send it to anyone. They double-click it to open it in a browser, with nothing to install and no internet needed

> The app always starts with a “tap to start” page, because browsers allow sound only after the user touches the screen.
` },
},
{
  id: 'install',
  th: { t: 'ติดตั้งลงเครื่อง', d: 'มีไอคอนของตัวเอง และใช้ได้ตอนไม่มีเน็ต', b: `
SoundNode ติดตั้งเป็นแอปได้จากเว็บโดยตรง

| เครื่อง | ทำอย่างไร |
|---|---|
| **คอมพิวเตอร์** (Chrome / Edge) | กดปุ่ม **⤓ ติดตั้งแอป** ที่แถบบน |
| **Android** (Chrome) | เมนู ⋮ → ติดตั้งแอป หรือ เพิ่มลงในหน้าจอหลัก |
| **iPhone / iPad** (Safari) | ปุ่มแชร์ → เพิ่มไปยังหน้าจอโฮม |

- เปิดเว็บตอนมีเน็ตหนึ่งครั้งก่อน หลังจากนั้นเปิดได้แม้ไม่มีเน็ต
- ต่อเน็ตเมื่อไร แอปจะได้รุ่นล่าสุดเอง
- บนคอมพิวเตอร์ ดับเบิลคลิกไฟล์ \`.snode\` หรือ \`.snproj\` เพื่อเปิดในแอปได้
` },
  en: { t: 'Install it on your device', d: 'Its own icon, and it works offline', b: `
SoundNode can be installed as an app straight from the web page.

| Device | How |
|---|---|
| **Computer** (Chrome / Edge) | Press **⤓ ติดตั้งแอป** (Install app) on the top bar |
| **Android** (Chrome) | Menu ⋮ → Install app, or Add to Home screen |
| **iPhone / iPad** (Safari) | Share button → Add to Home Screen |

- Open the site once while online. After that it opens without internet
- Whenever you are online, it picks up the latest version by itself
- On a computer, double-click a \`.snode\` or \`.snproj\` file to open it in the app
` },
},
  ],
},
{
  th: 'ต่อกับโลกจริง', en: 'Connecting to the real world',
  pages: [
{
  id: 'devices',
  th: { t: 'อุปกรณ์', d: 'เมาส์ มือถือ บอร์ด USB และอินเทอร์เน็ต', b: `
อุปกรณ์มีหน้าที่แค่ส่งสัญญาณเข้ามา ส่วนกราฟเป็นคนตัดสินใจว่าจะทำอะไร เพิ่มและเชื่อมต่อได้ที่ ☰ → **การจัดการอุปกรณ์**

| อุปกรณ์ | ได้อะไร | ใช้ได้กับ |
|---|---|---|
| **เมาส์ / นิ้ว** | X, Y (0–100) และการกด | ทุกเครื่อง ใช้ได้ทันที |
| **การเอียงเครื่อง** | เอียงซ้ายขวา หน้าหลัง ทิศ การเขย่า | มือถือและแท็บเล็ต |
| **บอร์ดผ่านสาย USB** | ค่าที่บอร์ดพิมพ์ออกมาทีละบรรทัด | Chrome / Edge บนคอมพิวเตอร์ |
| **อุปกรณ์ออนไลน์ (MQTT)** | ข้อความจากอินเทอร์เน็ต | ทุกเครื่องที่มีเน็ต |

## โหนดที่ใช้
- [[ev_device]] ทำงานเมื่อมีสัญญาณเข้ามา
- [[dev_get]] อ่านค่าล่าสุด ต่อเข้าช่องตัวเลขได้เลย
- [[dev_send]] ส่งค่ากลับไปหาอุปกรณ์

\`\`\`graph
dev_get d 0 30
map m 320 0
osc o 640 0
d.v0 > m.x
m.v0 > o.freq
\`\`\`

@try theremin

!> ตัวกลางออนไลน์แบบสาธารณะ ใครรู้หัวข้อหลักก็อ่านและส่งข้อความได้ อย่าส่งข้อมูลส่วนตัว และอย่าใช้คุมของที่อันตราย
` },
  en: { t: 'Devices', d: 'Mouse, phone, USB boards and the internet', b: `
A device only sends signals in. Your graph decides what to do with them. Add and connect devices in ☰ → **การจัดการอุปกรณ์** (Devices).

| Device | Gives you | Works on |
|---|---|---|
| **Mouse / finger** | X, Y (0–100) and presses | Everything, right away |
| **Tilt** | Left–right, front–back, heading, shaking | Phones and tablets |
| **Board over USB** | The values the board prints, line by line | Chrome / Edge on a computer |
| **Online device (MQTT)** | Messages from the internet | Anything that is online |

## The nodes
- [[ev_device]] runs when a signal arrives
- [[dev_get]] reads the latest value and goes straight into a number box
- [[dev_send]] sends a value back to the device

\`\`\`graph
dev_get d 0 30
map m 320 0
osc o 640 0
d.v0 > m.x
m.v0 > o.freq
\`\`\`

@try theremin

!> On a public online broker, anyone who knows your main topic can read and send messages. Never send private information, and never use it to control anything dangerous.
` },
},
{
  id: 'boards',
  th: { t: 'บอร์ด Arduino และ ESP32', d: 'คุมขาบอร์ดด้วยโหนด แล้วให้บอร์ดรันเองได้', b: `
กราฟคุมบอร์ดเป็น **ไฟล์แยก** จากกราฟเสียง มีเฉพาะโหนดที่บอร์ดทำได้จริง

## เริ่มโดยไม่ต้องมีบอร์ด
1. กด **+** ที่แถบแท็บ → **ควบคุมบอร์ด**
2. แผงขวาเลือก **บอร์ดจำลอง** ไว้
3. วางโหนดขาบอร์ด แล้วกด **▶ รัน** กดปุ่มและเลื่อนค่าที่แผงขวาได้เลย

\`\`\`graph
ev_pin e 0 0
pin_out o 330 0
e.x0 > o.x0
e.v0 > o.val
\`\`\`

## โหนดของบอร์ด
| โหนด | เทียบกับโค้ด |
|---|---|
| [[ev_pin]] | ตรวจขาใน \`loop()\` |
| [[pin_get]] | \`digitalRead()\` \`analogRead()\` |
| [[pin_out]] | \`digitalWrite()\` \`analogWrite()\` \`tone()\` และเซอร์โว |
| [[pulse_in]] | \`pulseIn()\` |
| [[brd_time]] | \`millis()\` |
| [[serial_print]] | \`Serial.println()\` |
| [[ee_put]] [[ee_get]] | \`EEPROM\` |

## ใช้บอร์ดจริง
1. แผงขวา → **เพิ่มบอร์ดจริง** แล้วทำตามขั้นตอนลงโปรแกรมด้วย Arduino IDE (ทำครั้งเดียว)
2. กด **เชื่อมต่อ** แล้วเลือกพอร์ต ใช้ Chrome หรือ Edge บนคอมพิวเตอร์
3. กด **▶ รัน** เพื่อคุมสด แก้กราฟได้โดยไม่ต้องลงโปรแกรมใหม่

## ให้บอร์ดรันเองโดยไม่ต้องต่อคอม
กด **ส่งลงบอร์ด** ที่แผงขวา กราฟจะเก็บในบอร์ด ถอดสายไปเสียบพาวเวอร์แบงก์ได้ ครั้งต่อไปเปิดไฟก็เริ่มเอง

- ตอนบอร์ดรันเอง จะคุยกับไฟล์เสียงไม่ได้ เพราะเสียงอยู่ที่คอม
- ตัวแปรกลับเป็นค่าเริ่มต้นทุกครั้งที่เปิดไฟ อยากให้จำ ใช้ [[ee_put]]
- กราฟต้องไม่ใหญ่เกินหน่วยความจำ ดูได้จากแถบที่แผงขวา

!> มอเตอร์ รีเลย์ และเซอร์โวตัวใหญ่ต้องใช้แหล่งจ่ายไฟแยก และห้ามต่อไฟบ้านเข้าขาบอร์ดเด็ดขาด

@try boardsound
` },
  en: { t: 'Arduino and ESP32 boards', d: 'Control pins with nodes, then let the board run alone', b: `
A board graph is a **separate file** from your audio graph. It contains only nodes that a board can really do.

## Start without a board
1. Press **+** on the tab bar → **ควบคุมบอร์ด** (Board control)
2. Keep **บอร์ดจำลอง** (Simulated board) selected in the right panel
3. Place board nodes and press **▶ รัน** (Run). Press buttons and move values in the right panel

\`\`\`graph
ev_pin e 0 0
pin_out o 330 0
e.x0 > o.x0
e.v0 > o.val
\`\`\`

## Board nodes
| Node | In code it would be |
|---|---|
| [[ev_pin]] | Checking a pin in \`loop()\` |
| [[pin_get]] | \`digitalRead()\` \`analogRead()\` |
| [[pin_out]] | \`digitalWrite()\` \`analogWrite()\` \`tone()\` and servo |
| [[pulse_in]] | \`pulseIn()\` |
| [[brd_time]] | \`millis()\` |
| [[serial_print]] | \`Serial.println()\` |
| [[ee_put]] [[ee_get]] | \`EEPROM\` |

## Use a real board
1. Right panel → **เพิ่มบอร์ดจริง** (Add a real board), then follow the steps to upload the program with the Arduino IDE (only once)
2. Press **เชื่อมต่อ** (Connect) and choose the port. Use Chrome or Edge on a computer
3. Press **▶ รัน** (Run) for live control. You can edit the graph without uploading again

## Let the board run without a computer
Press **ส่งลงบอร์ด** (Send to board) in the right panel. The graph is stored on the board, so you can unplug it and use a power bank. It starts by itself whenever it gets power.

- While running alone it cannot talk to your audio file, because the sound lives on the computer
- Variables return to their defaults at every power-on. Use [[ee_put]] to remember a value
- The graph must fit in the board's memory; watch the bar in the right panel

!> Motors, relays and large servos need their own power supply. Never connect mains electricity to a board pin.

@try boardsound
` },
},
  ],
},
];
