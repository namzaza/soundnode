/* สถาบันนักรังสรรค์ — บทเรียน การทดลอง และคำถามที่พบบ่อย (ไทย / อังกฤษ)
 * รูปแบบข้อความเหมือน data/guide.js · lv = ระดับ 1–3 · min = เวลาโดยประมาณ (นาที)
 */
window.AC_LEARN = [
{
  id: 'first-sound', lv: 1, min: 3,
  th: { t: 'เสียงแรกของคุณ', d: 'สร้างคลื่น ส่งออกลำโพง แล้วเปลี่ยนเสียงด้วยมือ', b: `
เสียงคืออากาศที่สั่นเป็นจังหวะ สั่นเร็วได้เสียงสูง สั่นช้าได้เสียงต่ำ บทนี้เราจะสร้างการสั่นนั้นขึ้นมาเอง

\`\`\`graph
osc o 0 0
speaker s 330 20
o.a0 > s.a0
\`\`\`

## ลงมือทำ
1. เปิด [SoundNode](../) แล้วกด **+** ที่แถบแท็บเพื่อสร้างไฟล์กราฟใหม่
2. คลิกขวาที่พื้นที่ว่าง พิมพ์ \`ตัวกำเนิดคลื่น\` แล้วกด {{Enter}} จะได้ [[osc]]
3. ทำแบบเดียวกันเพื่อวาง [[speaker]]
4. ลากจากจุด ● ด้านขวาของตัวกำเนิดคลื่น ไปที่จุด ● ด้านซ้ายของลำโพง
5. ลดเสียงลำโพงของเครื่องลงก่อน แล้วกด {{Space}} เพื่อรัน

คุณควรได้ยินเสียงนิ่ง ๆ ความถี่ 440 Hz คือโน้ตลา (A4) ที่วงดนตรีใช้เทียบเสียง

## ลองเปลี่ยนดู
- เลื่อน **ความถี่** ขึ้นเป็น 880 Hz เสียงสูงขึ้นหนึ่งอ็อกเทฟพอดี เพราะความถี่เพิ่มเป็นสองเท่า
- เลื่อน **แอมพลิจูด** เสียงดังขึ้นหรือเบาลง แต่ยังเป็นโน้ตเดิม
- เปลี่ยน **รูปคลื่น** เป็นสี่เหลี่ยมหรือฟันเลื่อย โน้ตเดิมแต่เสียงแข็งกว่า เพราะมีความถี่อื่นผสมอยู่

> **จำให้ได้:** ความถี่ = สูงหรือต่ำ · แอมพลิจูด = ดังหรือเบา · รูปคลื่น = สีสันของเสียง
` },
  en: { t: 'Your first sound', d: 'Create a wave, send it to a speaker, and change it by hand', b: `
Sound is air vibrating in a pattern. Fast vibration is a high sound, slow vibration is a low one. In this lesson you create that vibration yourself.

\`\`\`graph
osc o 0 0
speaker s 330 20
o.a0 > s.a0
\`\`\`

## Do it
1. Open [SoundNode](../) and press **+** on the tab bar to create a new graph file
2. Right-click an empty spot, type \`ตัวกำเนิดคลื่น\` (Oscillator) and press {{Enter}} to get [[osc]]
3. Do the same with \`ลำโพง\` (Speaker) to place [[speaker]]
4. Drag from the ● on the right of the oscillator to the ● on the left of the speaker
5. Turn your device volume down first, then press {{Space}} to run

You should hear a steady 440 Hz tone. That is the note A4, which orchestras use for tuning.

## Change things
- Move the **frequency** up to 880 Hz. The sound rises exactly one octave, because the frequency has doubled
- Move the **amplitude**. It gets louder or softer but stays the same note
- Change the **waveform** to square or sawtooth. Same note, harder sound, because other frequencies are mixed in

> **Remember:** frequency = high or low · amplitude = loud or soft · waveform = the color of the sound
` },
},
{
  id: 'see-sound', lv: 1, min: 5,
  th: { t: 'มองเห็นเสียงของตัวเอง', d: 'ใช้ไมโครโฟน ดูรูปคลื่น และหาชื่อโน้ตที่ร้อง', b: `
หูบอกว่าเสียงเป็นอย่างไร แต่ตาช่วยบอกว่า **ทำไม** ต่อไมโครโฟนเข้ากับจอสามแบบ แล้วดูเสียงของตัวเอง

\`\`\`graph
mic m 0 120
scope o 300 0
fft f 300 200
pitch p 620 90
m.a0 > o.a0
m.a0 > f.a0
o.a0 > p.a0
\`\`\`

## ลงมือทำ
1. วาง [[mic]] [[scope]] [[fft]] และ [[pitch]] แล้วต่อตามภาพ
2. กด **▶ รัน** แล้วอนุญาตให้เบราว์เซอร์ใช้ไมโครโฟน
3. ผิวปากหรือร้องเสียง “อา” ยาว ๆ

## อ่านแต่ละจออย่างไร
| จอ | แกนนอน | แกนตั้ง | ใช้ดู |
|---|---|---|---|
| [[scope]] | เวลา | การสั่น | รูปร่างของคลื่น |
| [[fft]] | ความถี่ | ความแรง (dB) | เสียงนี้มีความถี่อะไรผสมอยู่ |
| [[pitch]] | | | โน้ตอะไร เพี้ยนไปเท่าไร |

## ลองเปลี่ยนดู
- ผิวปาก: คลื่นเกือบเรียบ และ [[fft]] มียอดเดียว
- ร้อง “อา”: [[fft]] มีหลายยอดห่างเท่า ๆ กัน นั่นคือ **ฮาร์มอนิก**
- ร้อง “อี” ที่โน้ตเดียวกัน: ยอดอยู่ที่เดิม แต่สูงต่ำไม่เหมือนเดิม หูจึงแยกสระได้

!> อย่าต่อไมโครโฟนเข้าลำโพง เสียงจะวนกลับเข้าไมค์แล้วหอนดัง ถ้าอยากฟังให้ใส่หูฟัง

@try mic
` },
  en: { t: 'See your own voice', d: 'Use the microphone, watch the wave, and find the note you sing', b: `
Your ears tell you what a sound is like. Your eyes help you see **why**. Connect the microphone to three screens and look at your own voice.

\`\`\`graph
mic m 0 120
scope o 300 0
fft f 300 200
pitch p 620 90
m.a0 > o.a0
m.a0 > f.a0
o.a0 > p.a0
\`\`\`

## Do it
1. Place [[mic]], [[scope]], [[fft]] and [[pitch]], and connect them as in the picture
2. Press **▶ รัน** (Run) and allow the browser to use the microphone
3. Whistle, or sing a long “ah”

## How to read each screen
| Screen | Across | Up | Shows |
|---|---|---|---|
| [[scope]] | Time | Vibration | The shape of the wave |
| [[fft]] | Frequency | Strength (dB) | Which frequencies are mixed in this sound |
| [[pitch]] | | | Which note it is and how far off |

## Change things
- Whistle: the wave is almost smooth, and [[fft]] shows one peak
- Sing “ah”: [[fft]] shows many evenly spaced peaks. Those are **harmonics**
- Sing “ee” on the same note: the peaks stay in place but their heights change. That is how we tell vowels apart

!> Do not connect the microphone to a speaker. The sound loops back into the microphone and howls. Use headphones if you want to listen.

@try mic
` },
},
{
  id: 'cancel', lv: 1, min: 5,
  th: { t: 'เสียงบวกเสียงได้ความเงียบ', d: 'การซ้อนทับ และหลักการของหูฟังตัดเสียงรบกวน', b: `
เมื่อคลื่นสองลูกมาเจอกัน มันจะบวกกัน ยอดเจอยอดได้คลื่นใหญ่ขึ้น ยอดเจอท้องคลื่นหักล้างกันจนหมด

\`\`\`graph
osc a 0 0
osc b 0 210
mix m 310 70
scope s 600 40
speaker k 920 70
a.a0 > m.a0
b.a0 > m.a1
m.a0 > s.a0
s.a0 > k.a0
\`\`\`

## ลงมือทำ
1. วาง [[osc]] สองตัว ตั้งความถี่และแอมพลิจูดให้เท่ากันทุกอย่าง
2. ต่อเข้า [[mix]] แล้วต่อไป [[scope]] และ [[speaker]]
3. กด **▶ รัน** แล้วค่อย ๆ เลื่อน **เฟส** ของตัวที่สองจาก 0° ไป 180°

| เฟส | เกิดอะไรขึ้น |
|---|---|
| 0° | คลื่นเสริมกัน ดังที่สุด |
| 90° | ดังขึ้น แต่ไม่ถึงสองเท่า |
| 180° | หักล้างกันพอดี **เงียบสนิท** ทั้งที่ยังมีคลื่นอยู่สองลูก |

## เอาไปใช้จริง
หูฟังตัดเสียงรบกวนใช้ไมโครโฟนจับเสียงข้างนอก แล้วสร้างคลื่นที่กลับเฟส 180° มาบวกทับ [[invert]] ทำหน้าที่นี้ได้ในโหนดเดียว

## ลองเปลี่ยนดู
ตั้งเฟสกลับเป็น 0° แล้วให้ความถี่ต่างกันนิดเดียว เช่น 440 กับ 443 Hz เสียงจะดังเบาสลับกัน 3 ครั้งต่อวินาที เรียกว่า **บีตส์** นักดนตรีใช้ฟังสิ่งนี้ตอนตั้งสาย

@try cancel
` },
  en: { t: 'Sound plus sound equals silence', d: 'Superposition, and how noise-cancelling headphones work', b: `
When two waves meet, they add up. Peak on peak makes a bigger wave. Peak on valley cancels completely.

\`\`\`graph
osc a 0 0
osc b 0 210
mix m 310 70
scope s 600 40
speaker k 920 70
a.a0 > m.a0
b.a0 > m.a1
m.a0 > s.a0
s.a0 > k.a0
\`\`\`

## Do it
1. Place two [[osc]] nodes with exactly the same frequency and amplitude
2. Connect both to [[mix]], then on to [[scope]] and [[speaker]]
3. Press **▶ รัน** (Run) and slowly move the **phase** of the second one from 0° to 180°

| Phase | What happens |
|---|---|
| 0° | The waves support each other: loudest |
| 90° | Louder, but not double |
| 180° | They cancel exactly: **complete silence**, although two waves are still there |

## In real life
Noise-cancelling headphones pick up outside noise with a microphone, then add a copy shifted by 180°. [[invert]] does this in a single node.

## Change things
Set the phase back to 0° and make the frequencies slightly different, such as 440 and 443 Hz. The sound pulses 3 times a second. These are **beats**, and musicians listen for them when tuning.

@try cancel
` },
},
{
  id: 'buttons', lv: 1, min: 5,
  th: { t: 'กดแล้วมีเสียง', d: 'รู้จักอีเวนต์และเส้นขาว', b: `
ที่ผ่านมาเสียงดังตลอดเวลา คราวนี้เราจะให้เสียงดัง **เมื่อ** มีอะไรเกิดขึ้น จุดเริ่มคือโหนดอีเวนต์สีชมพู

\`\`\`graph
ev_button b 0 0
ev_key k 0 130
random r 0 270 lo=200 hi=800
play p 340 60
speaker s 660 90
b.x0 > p.x0
k.x0 > p.x0
r.v0 > p.freq
p.a0 > s.a0
\`\`\`

## ลงมือทำ
1. วาง [[ev_button]] [[play]] และ [[speaker]]
2. ต่อเส้นขาวจากปุ่มไปโหนดเล่นโน้ต แล้วต่อเสียงไปลำโพง
3. กด **▶ รัน** แล้วกดปุ่มบนโหนด จะได้ยินโน้ตสั้น ๆ หนึ่งครั้ง
4. เพิ่ม [[ev_key]] แล้วต่อเข้าจุดเดียวกัน ตอนนี้กดแป้น {{N}} ก็ได้
5. เพิ่ม [[random]] ตั้งขั้นต่ำ 200 ขีดจำกัด 800 แล้วต่อเข้าช่องความถี่

ทุกครั้งที่กด จะได้โน้ตไม่ซ้ำเดิม เพราะ [[play]] ขอเลขสุ่มใหม่ทุกครั้งก่อนเล่น

> จุดเข้า ▶ หนึ่งจุดรับเส้นขาวได้หลายเส้น แต่จุดเข้า ◆ รับได้ทีละเส้นเดียว

## ลองเปลี่ยนดู
- เปลี่ยน [[play]] เป็น [[sfx]] แล้วเลือกเสียงเหรียญหรือกระโดด
- เปลี่ยนปุ่มเป็น [[ev_tick]] ให้เล่นเองทุก 0.5 วินาที

@try notes
` },
  en: { t: 'Press to play', d: 'Meet events and white wires', b: `
Until now the sound played all the time. This time it plays **when** something happens. It all begins with a pink event node.

\`\`\`graph
ev_button b 0 0
ev_key k 0 130
random r 0 270 lo=200 hi=800
play p 340 60
speaker s 660 90
b.x0 > p.x0
k.x0 > p.x0
r.v0 > p.freq
p.a0 > s.a0
\`\`\`

## Do it
1. Place [[ev_button]], [[play]] and [[speaker]]
2. Draw a white wire from the button to the Play Note node, and an audio wire to the speaker
3. Press **▶ รัน** (Run), then press the button on the node. You hear one short note
4. Add [[ev_key]] and connect it to the same port. Now the {{N}} key works too
5. Add [[random]], set the minimum to 200 and the limit to 800, and connect it to the frequency box

Every press gives a different note, because [[play]] asks for a new random number each time.

> One ▶ input accepts many white wires, but one ◆ input accepts only a single value wire.

## Change things
- Replace [[play]] with [[sfx]] and choose the coin or jump sound
- Replace the button with [[ev_tick]] to play every 0.5 seconds automatically

@try notes
` },
},
{
  id: 'decide', lv: 2, min: 8,
  th: { t: 'ให้กราฟตัดสินใจเอง', d: 'ถ้าเสียงดังเกินไป ให้เตือน', b: `
กราฟที่ฉลาดต้องตอบคำถามแบบ **ถ้า…แล้ว…** ได้ บทนี้เราจะทำระบบเตือนเมื่อเสียงดังเกิน

\`\`\`graph
ev_tick t 0 0
mic m 0 150
level l 270 150
compare c 540 150 op=A_>_B b=−20
branch b 820 0
print p 1110 0
t.x0 > b.x0
m.a0 > l.a0
l.v1 > c.a
c.v0 > b.cond
b.x0 > p.x0
\`\`\`

## แบ่งเป็นสามคำถาม
1. **ตรวจเมื่อไร** — [[ev_tick]] ทุก 1 วินาที
2. **ตรวจอะไร** — [[level]] วัดความดังเป็น dB แล้ว [[compare]] ถามว่ามากกว่า −20 ไหม
3. **แล้วทำอะไร** — [[branch]] ไปทาง “ใช่” หรือ “ไม่” แล้ว [[print]] แสดงข้อความ

## ลงมือทำ
1. วางและต่อโหนดตามภาพ
2. ที่ [[compare]] เลือกเงื่อนไข \`A > B\` แล้วตั้งป้อนค่า 2 เป็น −20
3. ที่ [[print]] พิมพ์ข้อความ \`เบาหน่อยนะ\`
4. กด **▶ รัน** แล้วลองปรบมือใกล้ไมค์

> ความดังในคอมพิวเตอร์เป็นเลขติดลบ 0 dB คือดังที่สุดที่ระบบรับได้ ยิ่งติดลบมากยิ่งเบา

## ทำให้สั้นลง
[[ev_cross]] รวมขั้น “ตรวจ” และ “ถาม” ไว้ในโหนดเดียว ทำงานเฉพาะตอนค่า **ข้าม** เส้นที่ตั้งไว้ จึงไม่เตือนซ้ำทุกวินาที

@try protect
` },
  en: { t: 'Let the graph decide', d: 'If the sound is too loud, show a warning', b: `
A clever graph can answer **if … then …** questions. Here you build a warning for when things get too loud.

\`\`\`graph
ev_tick t 0 0
mic m 0 150
level l 270 150
compare c 540 150 op=A_>_B b=−20
branch b 820 0
print p 1110 0
t.x0 > b.x0
m.a0 > l.a0
l.v1 > c.a
c.v0 > b.cond
b.x0 > p.x0
\`\`\`

## Split it into three questions
1. **When do we check?** [[ev_tick]], every 1 second
2. **What do we check?** [[level]] measures loudness in dB, and [[compare]] asks whether it is above −20
3. **What do we do?** [[branch]] goes to “Yes” or “No”, and [[print]] shows a message

## Do it
1. Place and connect the nodes as in the picture
2. In [[compare]], choose \`A > B\` and set input 2 to −20
3. In [[print]], type a message such as \`Too loud!\`
4. Press **▶ รัน** (Run) and clap near the microphone

> Loudness inside a computer is a negative number. 0 dB is the loudest the system can handle, and more negative means quieter.

## Make it shorter
[[ev_cross]] combines “check” and “ask” in one node. It runs only when the value **crosses** the line you set, so it does not repeat the warning every second.

@try protect
` },
},
{
  id: 'melody', lv: 2, min: 8,
  th: { t: 'กล่องดนตรี', d: 'เก็บทำนองในรายการ แล้วเล่นวนไปเรื่อย ๆ', b: `
ทำนองคือโน้ตหลายตัวเรียงกัน ตรงกับ **รายการ** พอดี ถ้าหยิบทีละตัวตามจังหวะ ก็ได้กล่องดนตรี

\`\`\`graph
ev_tick t 0 0 sec=0.4
list_make l 0 160 i0=262 i1=330 i2=392
math d 310 150 op=A_mod_B b=4
list_get g 600 130
play p 890 0
speaker s 1200 30
t.x0 > p.x0
t.v0 > d.a
d.v0 > g.index
l.v0 > g.list
g.v0 > p.freq
p.a0 > s.a0
\`\`\`

## ลงมือทำ
1. [[list_make]] ใส่ความถี่ \`262\` \`330\` \`392\` \`523\` (โด มี ซอล โดสูง) กด **+** เพื่อเพิ่มช่อง
2. [[ev_tick]] ตั้งเป็น 0.4 วินาที ค่า ◆ “ครั้งที่” จะเพิ่มขึ้นทีละ 1
3. [[math]] เลือก \`A mod B\` ให้ B = 4 และผลลัพธ์เป็นจำนวนเต็ม
4. ต่อผลลัพธ์เข้า ID ของ [[list_get]] แล้วต่อค่าที่ได้เข้าความถี่ของ [[play]]
5. กด **▶ รัน**

## ทำไมต้องใช้ mod
\`mod\` คือเศษจากการหาร เมื่อหารด้วย 4 เศษจะวนอยู่แค่ 0 1 2 3 จึงไม่มีทางเลยท้ายรายการ

| ครั้งที่ | 4 | 5 | 6 | 7 | 8 | 9 |
|---|---|---|---|---|---|---|
| mod 4 | 0 | 1 | 2 | 3 | 0 | 1 |

## ลองเปลี่ยนดู
- เพิ่มโน้ตในรายการ แล้วเปลี่ยน 4 เป็นค่าจาก [[list_len]] จะได้ไม่ต้องแก้เลขเองอีก
- ใช้ [[hzmidi]] เพื่อพิมพ์ชื่อโน้ตอย่าง C4 แทนตัวเลขความถี่

@try melody
` },
  en: { t: 'A music box', d: 'Keep a melody in a list and play it round and round', b: `
A melody is several notes in order, which is exactly what a **list** is. Take one note per beat, and you have a music box.

\`\`\`graph
ev_tick t 0 0 sec=0.4
list_make l 0 160 i0=262 i1=330 i2=392
math d 310 150 op=A_mod_B b=4
list_get g 600 130
play p 890 0
speaker s 1200 30
t.x0 > p.x0
t.v0 > d.a
d.v0 > g.index
l.v0 > g.list
g.v0 > p.freq
p.a0 > s.a0
\`\`\`

## Do it
1. In [[list_make]], enter the frequencies \`262\` \`330\` \`392\` \`523\` (C, E, G, high C). Press **+** to add a slot
2. Set [[ev_tick]] to 0.4 seconds. Its ◆ “Count” goes up by 1 each time
3. In [[math]], choose \`A mod B\`, set B = 4, and set the result type to integer
4. Connect the result to the ID of [[list_get]], and its value to the frequency of [[play]]
5. Press **▶ รัน** (Run)

## Why mod?
\`mod\` is the remainder of a division. Divided by 4, the remainder only ever goes 0, 1, 2, 3, so it can never run past the end of the list.

| Count | 4 | 5 | 6 | 7 | 8 | 9 |
|---|---|---|---|---|---|---|
| mod 4 | 0 | 1 | 2 | 3 | 0 | 1 |

## Change things
- Add more notes and replace the 4 with the value from [[list_len]], so you never have to update it yourself
- Use [[hzmidi]] to type note names such as C4 instead of frequencies

@try melody
` },
},
{
  id: 'screen-app', lv: 2, min: 10,
  th: { t: 'แอปแรกที่มีหน้าจอ', d: 'แถบเลื่อนคุมเสียง แล้วส่งให้เพื่อนเปิดได้', b: `
บทนี้เราจะทำเครื่องเล่นเสียงที่มีแถบเลื่อนหนึ่งอัน และข้อความบอกความถี่ แล้วส่งออกเป็นแอป

\`\`\`graph
ui_get g 0 0
osc o 320 0
speaker s 640 20
ev_ui_value e 0 240
ui_text x 320 240
g.v0 > o.freq
o.a0 > s.a0
e.x0 > x.x0
e.v0 > x.x
\`\`\`

## ทำหน้าจอ
1. กด **+** ที่แถบแท็บ → **การจัดการ กลุ่มควบคุม UI**
2. ลาก **แถบเลื่อน** ลงจอ ตั้งต่ำสุด 100 สูงสุด 1000 ค่าเริ่มต้น 440
3. ลาก **กล่องข้อความ** ลงจอ

## ต่อกับกราฟ
1. กลับไปไฟล์กราฟ วาง [[ui_get]] แล้วเลือกแถบเลื่อน ต่อเข้าช่องความถี่ของ [[osc]]
2. วาง [[ev_ui_value]] แล้วต่อเข้า [[ui_text]] เลือกกล่องข้อความ พิมพ์ \`ความถี่ {x} Hz\`
3. กดปุ่ม **จอ UI** ในแถบเครื่องมือล่าง แล้วกด **▶ รัน** ลองเลื่อนดู

## ส่งให้เพื่อน
1. กด **🧪 ทดสอบแบบแอป** เพื่อดูแบบที่เพื่อนจะเห็น
2. กด **📦 ส่งออกเป็นแอป** แล้วส่งไฟล์ \`.html\` ไปได้เลย

> ทำไมใช้สองโหนด: [[ui_get]] ให้ค่าตลอดเวลา เหมาะกับเสียง ส่วน [[ev_ui_value]] ทำงานเฉพาะตอนมีการเลื่อน เหมาะกับการเปลี่ยนข้อความ
` },
  en: { t: 'Your first app with a screen', d: 'A slider that controls sound, ready to send to a friend', b: `
You will build a small sound player with one slider and a text showing the frequency, then export it as an app.

\`\`\`graph
ui_get g 0 0
osc o 320 0
speaker s 640 20
ev_ui_value e 0 240
ui_text x 320 240
g.v0 > o.freq
o.a0 > s.a0
e.x0 > x.x0
e.v0 > x.x
\`\`\`

## Make the screen
1. Press **+** on the tab bar → **การจัดการ กลุ่มควบคุม UI** (UI Control Group Manager)
2. Drag a **แถบเลื่อน** (Slider) onto the screen. Set minimum 100, maximum 1000, default 440
3. Drag a **กล่องข้อความ** (Text box) onto the screen

## Connect it to the graph
1. Go back to the graph. Place [[ui_get]], choose the slider, and connect it to the frequency box of [[osc]]
2. Place [[ev_ui_value]] and connect it to [[ui_text]]. Choose the text box and type \`Frequency {x} Hz\`
3. Press the **จอ UI** (UI screen) button in the bottom toolbar, press **▶ รัน** (Run), and move the slider

## Send it to a friend
1. Press **🧪 ทดสอบแบบแอป** (Test as app) to see what your friend will see
2. Press **📦 ส่งออกเป็นแอป** (Export as app) and send the \`.html\` file

> Why two nodes? [[ui_get]] gives the value all the time, which suits sound. [[ev_ui_value]] runs only when the slider moves, which suits changing text.
` },
},
{
  id: 'blink', lv: 2, min: 8,
  th: { t: 'ไฟกะพริบบนบอร์ด', d: 'โปรแกรมแรกของ Arduino โดยไม่เขียนโค้ด', b: `
ไฟกะพริบคือโปรแกรมแรกที่ทุกคนที่เรียนบอร์ดต้องทำ ในโค้ดใช้ \`digitalWrite\` และ \`delay\` ที่นี่ใช้สี่โหนด และลองกับ **บอร์ดจำลอง** ได้เลย

\`\`\`graph
ev_tick t 0 40 sec=0.5
flipflop f 290 20
pin_out a 600 -40 pin=D13 val=1
pin_out b 600 110 pin=D13 val=0
t.x0 > f.x0
f.x0 > a.x0
f.x1 > b.x0
\`\`\`

## ลงมือทำ
1. กด **+** ที่แถบแท็บ → **ควบคุมบอร์ด** แล้วเลือก **บอร์ดจำลอง** ที่แผงขวา
2. วาง [[ev_tick]] ตั้งเป็น 0.5 วินาที
3. ต่อเข้า [[flipflop]] ซึ่งสลับไปทาง A แล้ว B ไปเรื่อย ๆ
4. วาง [[pin_out]] สองตัว เลือกขา D13 ทั้งคู่ แบบ เปิด / ปิด ตัวทาง A ให้ค่าเป็น 1 ตัวทาง B ให้ค่าเป็น 0
5. กด **▶ รัน** แล้วดูไฟขา D13 ที่แผงขวา

## ไปต่อกับบอร์ดจริง
ขา D13 ของ Arduino Uno มีไฟติดอยู่บนบอร์ดแล้ว ไม่ต้องต่อวงจรเพิ่ม ทำตามหน้า [บอร์ด Arduino และ ESP32](#/guide/boards) แล้วกด **ส่งลงบอร์ด** ถอดสายไปเสียบพาวเวอร์แบงก์ ไฟก็ยังกะพริบอยู่

## ลองเปลี่ยนดู
- ใช้ [[ev_pin]] รับปุ่มแทน [[ev_tick]] กดหนึ่งครั้งเปิด กดอีกครั้งปิด
- เปลี่ยนเป็นแบบ ความแรง 0–100 ที่ขา D9 เพื่อหรี่ไฟ

@try boardsound
` },
  en: { t: 'Blink a light on a board', d: 'The classic first Arduino program, without code', b: `
A blinking light is the first program everyone makes on a board. In code you would use \`digitalWrite\` and \`delay\`. Here you use four nodes, and you can try it on the **simulated board** right away.

\`\`\`graph
ev_tick t 0 40 sec=0.5
flipflop f 290 20
pin_out a 600 -40 pin=D13 val=1
pin_out b 600 110 pin=D13 val=0
t.x0 > f.x0
f.x0 > a.x0
f.x1 > b.x0
\`\`\`

## Do it
1. Press **+** on the tab bar → **ควบคุมบอร์ด** (Board control), then choose **บอร์ดจำลอง** (Simulated board) in the right panel
2. Place [[ev_tick]] and set it to 0.5 seconds
3. Connect it to [[flipflop]], which goes to A, then B, over and over
4. Place two [[pin_out]] nodes, both on pin D13 in on / off mode. Set the value to 1 on path A and 0 on path B
5. Press **▶ รัน** (Run) and watch the D13 light in the right panel

## Move to a real board
Pin D13 on an Arduino Uno already has a light on the board, so no wiring is needed. Follow [Arduino and ESP32 boards](#/guide/boards), then press **ส่งลงบอร์ด** (Send to board). Unplug it, connect a power bank, and it keeps blinking.

## Change things
- Use [[ev_pin]] with a button instead of [[ev_tick]]: press once for on, again for off
- Switch to power 0–100 on pin D9 to dim the light

@try boardsound
` },
},
];

/* ---------- การทดลองสำเร็จรูปในแอป: g = กลุ่ม · [ชื่ออังกฤษ, คำอธิบายไทย, คำอธิบายอังกฤษ] ---------- */
window.AC_EXP_GROUPS = [
  { th: 'คลื่นและการซ้อนทับ', en: 'Waves and superposition', ids: ['interference', 'cancel', 'beats', 'harmonics'] },
  { th: 'ตัวกรองและการตัดเสียง', en: 'Filters and noise cancelling', ids: ['lowpass', 'notch', 'anc', 'comb', 'mic'] },
  { th: 'ตัวแปรและลอจิกกราฟ', en: 'Variables and logic', ids: ['calc', 'lfo', 'protect', 'zones', 'notes'] },
  { th: 'อุปกรณ์และ IoT', en: 'Devices and IoT', ids: ['theremin', 'tiltremote', 'boardsound', 'board'] },
  { th: 'แอปที่มีหน้าจอ', en: 'Apps with a screen', ids: ['tuner', 'ambulance', 'rhythm'] },
  { th: 'ระบบเสียงจำลอง', en: 'Simulated sound systems', ids: ['playlist', 'studio', 'melody', 'train', 'elevator', 'crossing', 'voice'] },
];
window.AC_EXP_TEXT = {
  interference: ['Wave interference', 'คลื่นสองลูกเสริมหรือหักล้างกัน ขึ้นกับความต่างเฟส', 'Two waves support or cancel each other, depending on their phase difference'],
  cancel: ['180° phase flip: sound disappears', 'แยกเสียงเป็นสองทาง กลับเฟสทางหนึ่ง แล้วรวมกันจนเงียบ', 'Split a sound in two, flip one copy, add them together, and hear nothing'],
  beats: ['Beats', 'ความถี่ใกล้กันสองตัวทำให้เสียงดังเบาเป็นจังหวะ', 'Two close frequencies make the loudness pulse'],
  harmonics: ['Harmonics and Fourier series', 'ต่อคลื่นไซน์ทีละลูกจนกลายเป็นคลื่นฟันเลื่อย', 'Stack sine waves one by one until they become a sawtooth'],
  lowpass: ['Low-pass filter', 'ตัดความถี่สูงออก แล้วฟังเสียงที่ทึบลง', 'Remove high frequencies and hear the sound get duller'],
  notch: ['Notch filter: remove a whistle', 'ตัดเสียงหอน 1 kHz ออก โดยดนตรีแทบไม่เปลี่ยน', 'Take out a 1 kHz whistle while the music stays almost the same'],
  anc: ['Noise-cancelling headphones', 'ดูว่าทำไมหูฟังตัดเสียงทุ้มได้ดีกว่าเสียงแหลม', 'See why headphones cancel low sounds better than high ones'],
  comb: ['Comb filter: echoes', 'เสียงสะท้อนทำให้บางความถี่หายไปเป็นซี่หวี', 'An echo wipes out some frequencies, like the teeth of a comb'],
  mic: ['See your own sound', 'ดูรูปคลื่นและสเปกตรัมของเสียงพูดตัวเอง', 'Watch the waveform and spectrum of your own voice'],
  calc: ['Calculate beats with variables', 'ใช้ตัวแปรกับโหนดคำนวณคุมความถี่จริง', 'Control real frequencies with variables and math nodes'],
  lfo: ['A moving filter', 'ให้ค่าแกว่งเปิดปิดตัวกรองไปมาเอง', 'Let a swinging value open and close a filter by itself'],
  protect: ['Automatic ear protection', 'ดังเกินเกณฑ์เมื่อไร กราฟลดเสียงให้เอง', 'When it gets too loud, the graph turns the volume down'],
  zones: ['Loudness zones', 'แบ่งความดังเป็นช่วงด้วยโหนดหลายสาขา', 'Sort loudness into ranges with multiple branches'],
  notes: ['Random note button', 'กดปุ่มหรือแป้น N เพื่อสุ่มเล่นโน้ต', 'Press a button or the N key to play a random note'],
  theremin: ['Theremin with a mouse or finger', 'ซ้ายขวาเปลี่ยนความถี่ บนล่างเปลี่ยนความดัง', 'Left–right changes the pitch, up–down changes the loudness'],
  tiltremote: ['Tilt a phone to control a computer', 'ส่งมุมเอียงผ่านอินเทอร์เน็ตไปเปลี่ยนเสียงอีกเครื่อง', 'Send the tilt angle over the internet to change sound on another device'],
  boardsound: ['Board controls sound (2 files)', 'ไฟล์บอร์ดกับไฟล์เสียงคุยกันด้วยสัญญาณ ใช้บอร์ดจำลองได้', 'A board file and an audio file talk through signals; works with the simulated board'],
  board: ['A button on a board makes sound', 'กดปุ่มบน Arduino หรือ ESP32 แล้วมีเสียงจากคอม', 'Press a button on an Arduino or ESP32 and the computer plays a sound'],
  tuner: ['Guitar tuner', 'ฟังเสียงสายกีตาร์แล้วบอกว่าเพี้ยนไปกี่เซนต์', 'Listens to a guitar string and shows how many cents it is off'],
  ambulance: ['Ambulance driving past', 'ฟังและดูเสียงไซเรนเลื่อนความถี่ตอนรถผ่าน', 'Hear and see a siren shift in pitch as it passes'],
  rhythm: ['Rhythm game', 'กดให้ตรงจังหวะ ได้คะแนนตามความแม่นเป็นมิลลิวินาที', 'Press on the beat and score by how precise you are, in milliseconds'],
  playlist: ['Switch songs by condition', 'ตัวแปรเดียวตัดสินว่าเพลงไหนได้เล่น', 'A single variable decides which song plays'],
  studio: ['Smart audio station', 'กราฟใหญ่ 105 โหนดที่รวมแทบทุกเรื่องไว้ด้วยกัน', 'One large graph of 105 nodes that uses almost everything'],
  melody: ['Melody sequencer', 'เก็บทำนองในรายการ แล้วส่งสัญญาณไปให้อีกส่วนเล่น', 'Keeps a melody in a list and signals another part to play it'],
  train: ['Train announcement system', 'ดิง ดอง แล้วประกาศชื่อสถานีตามลำดับ', 'Ding, dong, then announces each station in order'],
  elevator: ['Talking elevator', 'กดปุ่มชั้นบนจอ ลิฟต์วิ่ง มีกริ่ง และพูดบอกชั้น', 'Press a floor on the screen; the lift moves, chimes and speaks the floor'],
  crossing: ['Crosswalk signal with sound', 'ไฟจราจรที่ส่งเสียงบอกคนข้าม ด้วยตัวจับเวลาสามตัว', 'Traffic lights that tell pedestrians when to cross, using three timers'],
  voice: ['Talking clock and voice recorder', 'บอกเวลาเป็นคำพูด อัดเสียง แล้วเล่นกลับ', 'Speaks the time, records your voice and plays it back'],
};

/* ---------- คำถามที่พบบ่อย ---------- */
window.AC_FAQ = [
{ th: 'เสียง', en: 'Sound', q: [
  { id: 'no-sound', th: ['กดรันแล้วไม่มีเสียง', `
ไล่ตรวจตามลำดับนี้ ส่วนใหญ่เจอใน 3 ข้อแรก
1. มีเส้น ● ต่อไปถึง [[speaker]] หรือยัง
2. แท็บขึ้นไฟเขียวไหม ถ้าไม่ขึ้น กด **▶ รัน**
3. [[speaker]] ปิดเสียงอยู่ หรือแอมพลิจูดเป็น 0 หรือเปล่า
4. แท็บของเบราว์เซอร์ถูกปิดเสียงอยู่ไหม (ไอคอนลำโพงบนแท็บ)
5. ถ้าใช้ [[play]] หรือ [[playfile]] ต้องมีเส้นขาวมาถึงก่อนจึงจะมีเสียง

เปิด **แสดงการไหล** ({{L}}) แล้วดูว่าเสียงหยุดที่เส้นไหน`],
    en: ['I pressed Run but there is no sound', `
Check these in order. It is usually one of the first three.
1. Does a ● wire reach [[speaker]]?
2. Is the light on the tab green? If not, press **▶ รัน** (Run)
3. Is [[speaker]] muted, or is an amplitude set to 0?
4. Is the browser tab muted? (Look for a speaker icon on the tab)
5. [[play]] and [[playfile]] make sound only after a white wire arrives

Turn on **แสดงการไหล** (Show flow, {{L}}) to see at which wire the sound stops.`] },
  { id: 'howl', th: ['ใช้ไมโครโฟนแล้วเสียงหอนดังมาก', `
เสียงจากลำโพงวนกลับเข้าไมโครโฟน ให้ตัดเส้นที่ต่อจาก [[mic]] ไป [[speaker]] หรือใส่หูฟัง การดูกราฟและการวิเคราะห์ไม่ต้องต่อลำโพงก็ได้`],
    en: ['The microphone howls loudly', `
Sound from the speaker is looping back into the microphone. Remove the path from [[mic]] to [[speaker]], or use headphones. Screens and analysis work without a speaker.`] },
  { id: 'mic-off', th: ['ไมโครโฟนไม่ทำงาน', `
- กดอนุญาตเมื่อเบราว์เซอร์ถาม ถ้าเคยกดไม่อนุญาต ให้กดไอคอนหน้าช่องที่อยู่เว็บแล้วเปลี่ยนเป็นอนุญาต
- ไมโครโฟนใช้ได้เฉพาะเว็บที่ขึ้นต้นด้วย \`https\` หรือ \`localhost\`
- ปิดโปรแกรมอื่นที่ใช้ไมค์อยู่ แล้วโหลดหน้าใหม่`],
    en: ['The microphone does not work', `
- Choose Allow when the browser asks. If you blocked it before, click the icon beside the address and change it to Allow
- The microphone works only on addresses starting with \`https\` or on \`localhost\`
- Close other programs that use the microphone, then reload the page`] },
  { id: 'crack', th: ['เสียงแตกหรือกระตุก', `
- **เสียงแตก:** เสียงรวมดังเกินไป ลดแอมพลิจูดของแต่ละแหล่ง หรือลดอัตราขยายที่ [[mix]]
- **เสียงกระตุก:** เครื่องทำงานหนัก เปิด ☰ → **ตัวตรวจการประมวลผล** เพื่อดูว่าโหนดไหนใช้เวลามาก โหนดที่วาดภาพ เช่น [[spectro]] ใช้แรงมากกว่าโหนดอื่น`],
    en: ['The sound crackles or stutters', `
- **Crackling:** the total is too loud. Lower the amplitude of each source, or the gain in [[mix]]
- **Stuttering:** your device is working hard. Open ☰ → **ตัวตรวจการประมวลผล** (Performance monitor) to see which node takes the most time. Nodes that draw pictures, such as [[spectro]], need more power`] },
] },
{ th: 'กราฟและโหนด', en: 'Graphs and nodes', q: [
  { id: 'cant-connect', th: ['ลากเส้นแล้วต่อไม่ได้', `
- จุดต้องเป็นชนิดเดียวกัน: ● ต่อ ● · ▶ ต่อ ▶ · ◆ ต่อ ◆
- ต้องลากจากด้านขวา (ออก) ไปด้านซ้าย (เข้า)
- จุด ◆ คนละสีคือคนละประเภท แอปจะแทรก [[convert]] ให้ ดูหน้า [ประเภทข้อมูล](#/guide/types)
- [[timer_start]] รับลำดับจากรายการเท่านั้น`],
    en: ['I cannot connect a wire', `
- Ports must be the same shape: ● to ● · ▶ to ▶ · ◆ to ◆
- Drag from the right side (output) to the left side (input)
- ◆ ports of different colors have different types. The app inserts [[convert]] for you; see [Data types](#/guide/types)
- [[timer_start]] accepts its sequence only from a list`] },
  { id: 'not-run', th: ['โหนดสีเขียวไม่ทำงาน', `
โหนดดำเนินการทำงานเมื่อ **เส้นขาว ▶ มาถึง** เท่านั้น ตรวจว่ามีเส้นขาวต่อย้อนกลับไปถึงโหนดอีเวนต์สีชมพู ถ้าอยากให้ทำครั้งเดียวตอนเริ่ม ใช้ [[ev_start]]`],
    en: ['A green node does nothing', `
Action nodes work only **when a white wire ▶ arrives**. Check that white wires lead all the way back to a pink event node. To do something once at the beginning, use [[ev_start]].`] },
  { id: 'red-node', th: ['โหนดขึ้นสีแดง แปลว่าอะไร', `
โหนดหาสิ่งที่ต้องใช้ไม่เจอ อ่านข้อความบนโหนดได้เลย ที่พบบ่อยคือ
- **ไม่พบตัวแปร** ชื่อไม่ตรงกับที่สร้างไว้
- **โหนดของบอร์ด** ยังไม่ได้เชื่อมต่อ ใช้ขาเดียวสองแบบ หรือขานั้นทำแบบที่เลือกไม่ได้
- **โหนดที่บอร์ดทำไม่ได้** วางอยู่ในไฟล์ควบคุมบอร์ด`],
    en: ['What does a red node mean?', `
The node cannot find something it needs. Read the message on the node. Common reasons:
- **ไม่พบตัวแปร** (variable not found): the name does not match one you created
- **A board node**: not connected yet, one pin used in two modes, or a pin that cannot do the chosen mode
- **A node a board cannot run** was placed in a board file`] },
  { id: 'signal-miss', th: ['ส่งสัญญาณแล้วอีกไฟล์ไม่ได้รับ', `
ไฟล์ที่รับต้อง **เปิดอยู่และกำลังรัน** และทั้งสองฝั่งต้องเลือกสัญญาณชื่อเดียวกัน ใช้ ☰ → **รันทุกไฟล์ที่เปิดอยู่** เพื่อเริ่มพร้อมกัน`],
    en: ['The other file does not receive my signal', `
The receiving file must be **open and running**, and both sides must choose the same signal name. Use ☰ → **รันทุกไฟล์ที่เปิดอยู่** (Run all open files) to start them together.`] },
] },
{ th: 'ไฟล์และการแบ่งปัน', en: 'Files and sharing', q: [
  { id: 'lost-audio', th: ['ส่งไฟล์ให้เพื่อนแล้วเสียงหาย', `
ไฟล์ \`.snode\` เก็บแค่ชื่อของไฟล์เสียง ให้บันทึกเป็นโปรเจกต์ \`.snproj\` ({{Ctrl+Shift+S}}) ซึ่งใส่ไฟล์เสียงไปด้วย`],
    en: ['I sent a file to a friend and the audio is missing', `
A \`.snode\` file keeps only the name of an audio file. Save a \`.snproj\` project ({{Ctrl+Shift+S}}) instead; it includes the audio.`] },
  { id: 'where-saved', th: ['งานของฉันเก็บอยู่ที่ไหน', `
แอปจำงานล่าสุดไว้ใน **เบราว์เซอร์ของเครื่องนี้** ไม่ได้ส่งขึ้นอินเทอร์เน็ต ถ้าล้างข้อมูลเบราว์เซอร์หรือเปลี่ยนเครื่อง งานจะไม่ตามไป จึงควรกดบันทึกเป็นไฟล์เก็บไว้เสมอ`],
    en: ['Where is my work stored?', `
The app remembers your latest work in **this browser on this device**. Nothing is uploaded. If you clear browser data or change devices, it does not follow you, so always save a file too.`] },
  { id: 'need-install', th: ['คนที่เปิดแอปของฉันต้องติดตั้งอะไรไหม', `
ไม่ต้อง ไฟล์ \`.html\` ที่ส่งออกเปิดในเบราว์เซอร์ได้เลย ไม่ต้องต่อเน็ต และคนเปิดจะเห็นเฉพาะจอ UI แก้กราฟไม่ได้`],
    en: ['Do people need to install anything to open my app?', `
No. The exported \`.html\` file opens in any modern browser without internet. People see only the UI screen and cannot edit the graph.`] },
] },
{ th: 'บอร์ดและอุปกรณ์', en: 'Boards and devices', q: [
  { id: 'board-connect', th: ['เชื่อมต่อบอร์ดไม่ได้', `
1. ใช้ Chrome หรือ Edge บนคอมพิวเตอร์
2. ปิด Serial Monitor ของ Arduino IDE เพราะพอร์ตใช้ได้ทีละโปรแกรม
3. ใช้สาย USB ที่ส่งข้อมูลได้ บางเส้นชาร์จไฟได้อย่างเดียว
4. ลงโปรแกรม SoundNode ในบอร์ดแล้วหรือยัง ดู [บอร์ด Arduino และ ESP32](#/guide/boards)`],
    en: ['I cannot connect my board', `
1. Use Chrome or Edge on a computer
2. Close the Serial Monitor in the Arduino IDE, because only one program can use the port
3. Use a USB cable that carries data; some cables only charge
4. Has the SoundNode program been uploaded to the board? See [Arduino and ESP32 boards](#/guide/boards)`] },
  { id: 'no-board', th: ['ไม่มีบอร์ด เรียนได้ไหม', `
ได้ เลือก **บอร์ดจำลอง** ที่แผงขวาของไฟล์ควบคุมบอร์ด กดปุ่ม หมุนค่า และดูไฟได้เหมือนจริง ได้บอร์ดเมื่อไรค่อยเปลี่ยนที่จุดเดียว กราฟไม่ต้องแก้`],
    en: ['Can I learn without a board?', `
Yes. Choose **บอร์ดจำลอง** (Simulated board) in the right panel of a board file. You can press buttons, turn values and watch lights. When you get a real board, switch it in that one place; the graph stays the same.`] },
  { id: 'tilt', th: ['การเอียงมือถือไม่ทำงาน', `
ต้องเปิดผ่านเว็บที่ขึ้นต้นด้วย \`https\` และบน iPhone ต้องแตะจอหนึ่งครั้งแล้วกดอนุญาต คอมพิวเตอร์ส่วนใหญ่ไม่มีเซนเซอร์นี้`],
    en: ['Tilting my phone does nothing', `
The page must be opened from an address starting with \`https\`. On an iPhone, tap the screen once and choose Allow. Most computers do not have this sensor.`] },
] },
];
