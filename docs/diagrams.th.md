# Diagram

[English](diagrams.md) | **ภาษาไทย**

[Scramble Desk](../README.th.md) ทำงานอย่างไร ดูเป็นภาพ GitHub วาดภาพจากข้อความในไฟล์นี้ ([Mermaid](https://mermaid.js.org)) เมื่อแอปเปลี่ยนให้แก้ข้อความตาม

ถ้าอยากเห็นหน้าจอจริง ดู [screen flow พร้อมภาพ](screen-flow.th.md)

**สำหรับ Delegate**

1. [นำ passcode เข้าเครื่อง](#passcodes)
2. [รายการ set](#checklist)
3. [เพิ่ม passcode ภายหลัง](#add)
4. [หน้า Schedule](#schedule)
5. [เปิด set](#open)

**สำหรับนักพัฒนา**

6. [ข้อมูลไปที่ไหนบ้าง](#data)
7. [ล็อกและปลดล็อก](#lock)
8. [set ไหนเป็นของกลุ่มไหน](#match)
9. [ไฟล์ของโค้ด](#files)

ใน screen flow กล่องสี่เหลี่ยมคือหน้าจอ กล่องปลายมนคือแผ่นที่เลื่อนขึ้นมาทับรายการ และกล่องขอบคู่คืออีกหน้าหนึ่ง คำในวงเล็บคือชื่อใน `app.js` หรือ `schedule.js`

<a id="passcodes"></a>

## 1. นำ passcode เข้าเครื่อง

```mermaid
flowchart TD
  visit([เปิดหน้าเว็บ]) --> stored{ในเครื่องมี<br/>passcode ไหม}
  stored -->|มี| locked["Enter your PIN<br/>(locked)"]
  stored -->|ไม่มี| start["No passcodes on this phone<br/>(start)"]

  start -->|Schedule and groups| schedule[[หน้า Schedule]]
  start -->|Paste scramble passcodes| read{ข้อความ<br/>เป็นแบบไหน}
  start -->|Open from a file| read

  read -->|รายการของ Scramble Organizer<br/>หรือไฟล์ของ TNoodle| check["Check the passcodes<br/>(check)"]
  read -->|ไฟล์ล็อก| words["Type the 4 words<br/>(words)"]
  read -.->|อย่างอื่น| refused[ไม่รับ และบอกเหตุผล]

  check -->|เพิ่มชุดสำรอง| check
  check -->|Continue| setPin["Set a PIN ใส่สองครั้ง<br/>(setPin)"]
  words -->|คำถูกต้อง| setPin
  setPin -->|ตรงกันทั้งสองครั้ง| list["รายการ set<br/>(list)"]
  locked -->|PIN ถูก| list
```

- ถ้ามือถือไม่ยอมให้หน้าเว็บอ่านคลิปบอร์ด จะมีช่องให้วางเองขึ้นมาก่อน (`paste`)
- ไฟล์ล็อกใช้วิธีวางไม่ได้ ต้องเปิดจากไฟล์
- ไฟล์ของ TNoodle ต้องใช้ตารางแข่ง จึงต้องโหลดตารางก่อน
- ก่อนตั้ง PIN จะยังไม่มีการเก็บ passcode ลงเครื่อง

<a id="checklist"></a>

## 2. รายการ set

```mermaid
flowchart LR
  list["รายการ set<br/>(list)"]

  list <-->|Groups, Judges, Competitors| group["คนในกลุ่ม<br/>(group)"]
  list <-->|Large| large["passcode ตัวใหญ่<br/>(large)"]
  list -->|Schedule: ล็อกก่อน| schedule[[หน้า Schedule]]
  list -->|Backup| backup(["Open a backup set?<br/>(backup)"])
  list -->|แตะกลุ่มที่ไม่มี passcode| lack(["Has no passcode<br/>(lack)"])
  list -->|ปุ่ม ⋯| menu(["More<br/>(menu)"])

  lack -->|Use a backup set| backup
  lack -->|Add passcodes| add["Add passcodes<br/>(add)"]
  backup -->|แตะ set สำรอง| list

  menu -->|Add passcodes| add
  menu -->|Send to a delegate| send["คำ 4 คำ<br/>และไฟล์ล็อก<br/>(send)"]
  menu -->|Take over a shift| takeOver["แตะ set ล่าสุด<br/>ที่เปิดไปแล้ว"]
  menu -->|Lock now| locked["Enter your PIN<br/>(locked)"]
  menu -->|Delete all passcodes| wipe(["Delete all passcodes?<br/>(wipe)"])

  takeOver -->|แตะ set หรือ Cancel| list
  wipe -->|ลบ| start["No passcodes on this phone<br/>(start)"]
```

- หน้าจอและแผ่นอื่นทุกอันมีปุ่มกลับมาที่รายการ
- **Forgot the PIN?** ในหน้าใส่ PIN เปิดคำถามเดียวกับ **Delete all passcodes**
- ไม่ว่าอยู่หน้าจอไหน เมื่อออกจากหน้าเว็บจะล็อกเสมอ ดู [ล็อกและปลดล็อก](#lock)

<a id="add"></a>

## 3. เพิ่ม passcode ภายหลัง

```mermaid
flowchart TD
  add["Add passcodes<br/>(add)"]
  add -->|Paste scramble passcodes| main["อ่านเป็น<br/>scramble หลัก"]
  add -->|Paste backup passcodes:<br/>เฉพาะไฟล์ของ TNoodle| spare["อ่านเป็น<br/>scramble สำรอง"]
  add -->|Open from a file| kind{ไฟล์<br/>เป็นแบบไหน}

  kind -->|รายการของ Scramble Organizer| main
  kind -->|ไฟล์ล็อก| words["Type the 4 words<br/>(words)"]
  kind -->|ไฟล์ของ TNoodle| which["What is in this file?<br/>(which)"]
  words --> main
  which -->|Main scrambles| main
  which -->|Backup scrambles| spare

  main --> more["Check the new passcodes<br/>(checkMore)"]
  spare --> more
  more -->|Add: เฉพาะที่ขาด| list["รายการ set<br/>(list)"]
  more -->|Replace: เปลี่ยน set<br/>ที่ยังไม่เปิดด้วย| list
```

- ข้อความของ TNoodle ที่วางจะนับตามปุ่มที่กด หน้าเว็บจะถามเฉพาะเมื่อเปิดจากไฟล์
- รายการหรือไฟล์ล็อกอาจมี set สำรองมาด้วย ซึ่งจะถูกเพิ่มให้เช่นกัน
- ถ้าไม่รับ จะกลับมาที่ **Add passcodes** พร้อมเหตุผล
- มือถือบางรุ่นซ่อนหน้าเว็บไว้หลังหน้าต่างเลือกไฟล์ หน้าเว็บจึงล็อก หลังใส่ PIN แล้วจะทำต่อกับไฟล์นั้น

<a id="schedule"></a>

## 4. หน้า Schedule

```mermaid
flowchart LR
  visit([เปิดหน้าเว็บ]) --> stored{ในเครื่องมี<br/>ตารางแข่งไหม}
  stored -->|ไม่มี| pick["ค้นหางานแข่ง<br/>(pick)"]
  stored -->|มี| day["รอบแข่งของวันนั้น<br/>(day)"]

  pick -->|เลือกงาน| day
  day <-->|แตะรอบ| group["คนในกลุ่ม<br/>(group)"]
  day -->|ปุ่ม ⋯| menu(["More"])
  menu -->|Change competition| pick
  day -->|Passcodes| passcodes[[หน้า Passcodes]]
  pick -->|Go to passcodes| passcodes
```

หน้านี้ขอข้อมูลกลุ่มล่าสุดจากเว็บ WCA เมื่อเปิดหน้า เมื่อกลับมาหลังผ่านไปหนึ่งนาทีขึ้นไป และเมื่อกด **Update** ถ้าไม่มีอินเทอร์เน็ตจะใช้ตารางที่มีอยู่

<a id="open"></a>

## 5. เปิด set

```mermaid
flowchart TD
  tap([แตะ set]) --> shift{กำลัง<br/>รับกะต่อไหม}
  shift -->|ใช่| upto[ติ๊กทุก set<br/>จนถึงชุดนี้]
  shift -->|ไม่| early{ยังไม่เคยเปิด<br/>และเร็วไป 30 นาที<br/>ขึ้นไปไหม}

  early -->|ใช่| ask(["ถามว่าจะเปิดเลยไหม<br/>(early)"])
  early -->|ไม่| copy{คัดลอก<br/>ได้ไหม}
  ask -->|Wait| nothing([ไม่มีอะไรเปลี่ยน])
  ask -->|เปิดเลย| copy

  copy -->|ได้| copied[คัดลอกและแสดงให้ดู]
  copy -->|ไม่ได้| type[แสดงให้พิมพ์ตาม]
  copied --> first{เคยเปิด<br/>แล้วไหม}
  type --> first

  first -->|ยัง| tick[ติ๊ก และจดเวลาไว้]
  first -->|เคย| again[เครื่องหมายอยู่ตามเดิม<br/>เอาออกได้ด้วย<br/>Mark as not opened]
  tick --> save[(บันทึกในเครื่อง)]
  upto --> save
  again --> save
```

- **Undo** มีให้กดทันทีหลังติ๊ก รวมถึงหลังรับกะต่อ
- ถ้างานเร็วกว่าตาราง 30 นาทีขึ้นไปอยู่แล้ว หน้าเว็บจะไม่ถามซ้ำทุกกลุ่ม
- set สำรองก็ถามแบบเดียวกัน ถ้าใช้เป็น extra attempt จะดูจากเวลาเริ่มของรอบ หน้าเว็บจะจดว่าใช้กับรอบไหน และจดกลุ่มด้วยถ้ากลุ่มนั้นไม่มี passcode ของตัวเอง

<a id="data"></a>

## 6. ข้อมูลไปที่ไหนบ้าง

```mermaid
flowchart TB
  subgraph computer [คอมพิวเตอร์]
    tnoodle[TNoodle] -->|zip| organizer[Scramble Organizer]
  end
  wca[(เว็บ WCA)]

  subgraph phone [มือถือ]
    passcodes["หน้า Passcodes<br/>ใช้เครือข่ายไม่ได้"]
    schedule["หน้า Schedule<br/>ต่อได้เฉพาะเว็บ WCA"]
    box[("box<br/>เข้ารหัสด้วย PIN")]
    plan[("schedule<br/>ไม่เข้ารหัส")]
    progress[("progress<br/>ไม่เข้ารหัส<br/>ไม่มี passcode")]
  end

  other[มือถือของ Delegate อีกคน]
  pdf[PDF ของ set]

  tnoodle -->|ไฟล์ passcode ไม่ได้ล็อก| passcodes
  organizer -->|รายการ หรือไฟล์ล็อก| passcodes
  wca -->|ตารางแข่ง กลุ่ม ชื่อคน| schedule

  passcodes <--> box
  passcodes --> progress
  progress --> schedule
  schedule --> plan
  plan --> passcodes

  passcodes -->|ไฟล์ล็อก<br/>บอกคำ 4 คำต่อหน้า| other
  passcodes -->|คลิปบอร์ด:<br/>ทีละ passcode| pdf
```

ทั้งหมดอยู่ใน `localStorage` และชื่อขึ้นต้นด้วย `scramble-checklist.`:

| ชื่อ | เก็บอะไร | เข้ารหัส | หน้าที่เขียน | หน้าที่อ่าน |
|---|---|---|---|---|
| `box` | passcode เครื่องหมาย เวลา และคำ 4 คำ | ใช่ | Passcodes | Passcodes |
| `progress` | ชื่อ set และเวลาที่เปิด | ไม่ | Passcodes | Schedule |
| `schedule` | รอบ กลุ่ม และชื่อคน | ไม่ | Schedule | ทั้งสองหน้า |
| `fails` | ใส่ PIN ผิดกี่ครั้ง และต้องรอถึงเมื่อไร | ไม่ | Passcodes | Passcodes |
| `theme` | สว่างหรือมืด | ไม่ | ทั้งสองหน้า | ทั้งสองหน้า |

การจำกัดเครือข่ายอยู่ใน `Content-Security-Policy` ของ `index.html` และ `schedule.html` แต่เบราว์เซอร์ไม่ได้แยก `localStorage` ของสองหน้านี้ออกจากกัน `schedule.js` จึงต้องไม่อ่าน `box`

<a id="lock"></a>

## 7. ล็อกและปลดล็อก

```mermaid
stateDiagram-v2
  state "ไม่มี passcode" as Empty
  state "ปลดล็อก: passcode อยู่ในหน่วยความจำ" as Unlocked
  state "ล็อก: มีแค่ box ที่เข้ารหัส" as Locked
  state "ล็อก และต้องรอ" as Waiting

  [*] --> Empty: ยังไม่มีอะไรเก็บไว้
  [*] --> Locked: มี box เก็บไว้
  Empty --> Unlocked: ใส่ passcode และตั้ง PIN
  Unlocked --> Locked: ออกจากหน้าเว็บ, Lock now หรือ Schedule
  Locked --> Unlocked: PIN ถูก
  Locked --> Waiting: PIN ผิด ตั้งแต่ครั้งที่ 5
  Waiting --> Locked: ครบเวลา
  Unlocked --> Empty: Delete all passcodes
  Locked --> Empty: Forgot the PIN
  Waiting --> Empty: Forgot the PIN
```

- ใส่ PIN ผิดครั้งที่ 5 ต้องรอ 30 วินาที แล้วเพิ่มเป็นสองเท่าทุกครั้งที่ผิดอีก สูงสุด 15 นาที เมื่อใส่ PIN ถูกจะเริ่มนับใหม่
- กุญแจสร้างด้วย PBKDF2 (SHA-256, 600,000 รอบ) และเข้ารหัสด้วย AES-256-GCM ไฟล์ล็อกใช้รูปแบบเดียวกัน แต่ใช้คำ 4 คำแทน PIN
- เมื่อล็อก หน้าเว็บจะลืม passcode และกุญแจ แต่การบันทึกที่เริ่มไปแล้วจะทำจนเสร็จ

<a id="match"></a>

## 8. set ไหนเป็นของกลุ่มไหน

กลุ่ม 1 ใช้ Set A กลุ่ม 2 ใช้ Set B ไปเรื่อย ๆ ส่วน Fewest Moves และ Multiple Blindfolded ใช้หนึ่ง set ต่อหนึ่ง attempt `layout.js` คำนวณใหม่ทุกครั้งที่เปิดรายการ และไม่แก้รายการที่เก็บไว้

```mermaid
flowchart TD
  set([set ที่มี passcode]) --> plan{มีตารางของงานนี้<br/>ในเครื่องไหม}
  plan -->|ไม่มี| pasted[เรียงตามรายการ<br/>ไม่มีชื่อคน]
  plan -->|มี| one{ตรงกับกลุ่มหรือ attempt<br/>เดียวพอดีไหม}
  one -->|ใช่| placed[อยู่ในรอบของตัวเอง<br/>พร้อมชื่อคน]
  one -->|ไม่| round{รอบนั้นยังไม่มีกลุ่ม<br/>หรือมีกลุ่มนี้ซ้ำไหม}
  round -->|ใช่| unsure[อยู่ในรอบของตัวเอง<br/>แต่เตือนว่ากลุ่มไม่แน่นอน]
  round -->|ไม่| loose[No group now<br/>ท้ายรายการ]

  group([กลุ่มที่ไม่มี set]) --> lack[เตือนว่าไม่มี passcode]
  lack --> add[Add passcodes]
  lack --> backup[Use a backup set]
```

- ถ้ากลุ่มเดียวกันอยู่สองห้อง จะตัดสินจากสถานที่และห้อง ถ้ายังตัดสินไม่ได้ถือว่าไม่แน่นอน
- ถ้าไม่มี set ไหนตรงกับตารางแข่งเลย จะเรียงตามรายการเดิม
- set ใต้ **No group now** จะไม่ขึ้นเป็น set ถัดไป แต่ยังเปิดได้

<a id="files"></a>

## 9. ไฟล์ของโค้ด

ลูกศรหมายถึง "import"

```mermaid
flowchart TD
  subgraph pages [หน้าเว็บ]
    app[app.js]
    schedule[schedule.js]
  end
  subgraph shared [ส่วนแสดงผลที่ใช้ร่วมกัน]
    views[views.js]
    icons[icons.js]
  end
  subgraph logic [logic ที่ไม่มีโค้ดของหน้าเว็บ ทดสอบด้วย Node]
    add[add.js]
    tnoodle[tnoodle.js]
    layout[layout.js]
    core[core.js]
    progress[progress.js]
    words[words.js]
    wcif[wcif.js]
  end

  app --> views & icons & add & tnoodle & layout & core & progress
  schedule --> views & icons & layout & progress
  views --> icons & progress
  add --> tnoodle & layout & core
  tnoodle --> layout & core
  core --> words
```

- ไม่ได้วาดเส้นไป `wcif.js` เพื่อให้อ่านง่าย ทุกไฟล์ในภาพ import ไฟล์นี้ ยกเว้น `core.js` และ `words.js`
- `theme.js` และ `sw.js` ไม่ใช่ module ไฟล์ HTML ทั้งสองโหลด `theme.js` และสคริปต์ของทั้งสองหน้าลงทะเบียน `sw.js`
- `core.js` เปิด box ได้ ทั้ง `schedule.js` และไฟล์ที่มัน import ไม่ได้ใช้ไฟล์นี้
