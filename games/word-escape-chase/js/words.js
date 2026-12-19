/**
 * Extracted from user-provided Malaysian Primary School trilingual dictation PDFs:
 * - 一年级华国英听写表（上半年）.pdf
 * - 二年级华国英听写表（上半年）.pdf
 * - 三年级华国英听写表（上半年）.pdf
 */
const RAW_WORD_BANK = [
  // ===== Grade 1 =====
  { en: "one", zh: "一", grade: 1, unit: "Unit 1 Hello, Friends! · 第 01 组" },
  { en: "two", zh: "二", grade: 1, unit: "Unit 1 Hello, Friends! · 第 01 组" },
  { en: "three", zh: "三", grade: 1, unit: "Unit 1 Hello, Friends! · 第 01 组" },
  { en: "four", zh: "四", grade: 1, unit: "Unit 1 Hello, Friends! · 第 01 组" },
  { en: "five", zh: "五", grade: 1, unit: "Unit 1 Hello, Friends! · 第 01 组" },
  { en: "six", zh: "六", grade: 1, unit: "Unit 1 Hello, Friends! · 第 02 组" },
  { en: "seven", zh: "七", grade: 1, unit: "Unit 1 Hello, Friends! · 第 02 组" },
  { en: "eight", zh: "八", grade: 1, unit: "Unit 1 Hello, Friends! · 第 02 组" },
  { en: "nine", zh: "九", grade: 1, unit: "Unit 1 Hello, Friends! · 第 02 组" },
  { en: "ten", zh: "十", grade: 1, unit: "Unit 1 Hello, Friends! · 第 02 组" },
  { en: "red", zh: "红色", grade: 1, unit: "Unit 1 Hello, Friends! · 第 03 组" },
  { en: "blue", zh: "蓝色", grade: 1, unit: "Unit 1 Hello, Friends! · 第 03 组" },
  { en: "yellow", zh: "黄色", grade: 1, unit: "Unit 1 Hello, Friends! · 第 03 组" },
  { en: "white", zh: "白色", grade: 1, unit: "Unit 1 Hello, Friends! · 第 03 组" },
  { en: "sun", zh: "太阳", grade: 1, unit: "Unit 1 Hello, Friends! · 第 03 组" },
  { en: "ant", zh: "蚂蚁", grade: 1, unit: "Unit 1 Hello, Friends! · 第 04 组" },
  { en: "apple", zh: "苹果", grade: 1, unit: "Unit 1 Hello, Friends! · 第 04 组" },
  { en: "arm", zh: "手臂", grade: 1, unit: "Unit 1 Hello, Friends! · 第 04 组" },
  { en: "pen", zh: "钢笔", grade: 1, unit: "Unit 1 Hello, Friends! · 第 04 组" },
  { en: "paper", zh: "纸", grade: 1, unit: "Unit 1 Hello, Friends! · 第 04 组" },
  { en: "clock", zh: "时钟", grade: 1, unit: "Unit 2 My Happy Classroom · 第 05 组" },
  { en: "window", zh: "窗户", grade: 1, unit: "Unit 2 My Happy Classroom · 第 05 组" },
  { en: "chair", zh: "椅子", grade: 1, unit: "Unit 2 My Happy Classroom · 第 05 组" },
  { en: "pencil case", zh: "铅笔盒", grade: 1, unit: "Unit 2 My Happy Classroom · 第 05 组" },
  { en: "coloured pencils", zh: "彩色铅笔", grade: 1, unit: "Unit 2 My Happy Classroom · 第 05 组" },
  { en: "ruler", zh: "尺", grade: 1, unit: "Unit 2 My Happy Classroom · 第 06 组" },
  { en: "rubber", zh: "橡皮擦", grade: 1, unit: "Unit 2 My Happy Classroom · 第 06 组" },
  { en: "book", zh: "书", grade: 1, unit: "Unit 2 My Happy Classroom · 第 06 组" },
  { en: "marker", zh: "记号笔", grade: 1, unit: "Unit 2 My Happy Classroom · 第 06 组" },
  { en: "desk", zh: "课桌", grade: 1, unit: "Unit 2 My Happy Classroom · 第 06 组" },
  { en: "whiteboard", zh: "白板", grade: 1, unit: "Unit 2 My Happy Classroom · 第 07 组" },
  { en: "bag", zh: "书包", grade: 1, unit: "Unit 2 My Happy Classroom · 第 07 组" },
  { en: "bin", zh: "垃圾桶", grade: 1, unit: "Unit 2 My Happy Classroom · 第 07 组" },
  { en: "zip", zh: "拉链", grade: 1, unit: "Unit 2 My Happy Classroom · 第 07 组" },
  { en: "map", zh: "地图", grade: 1, unit: "Unit 2 My Happy Classroom · 第 07 组" },
  { en: "mother", zh: "妈妈", grade: 1, unit: "Unit 2 My Happy Classroom · 第 08 组" },
  { en: "in", zh: "在里面", grade: 1, unit: "Unit 2 My Happy Classroom · 第 08 组" },
  { en: "on", zh: "在上面", grade: 1, unit: "Unit 2 My Happy Classroom · 第 08 组" },
  { en: "under", zh: "在下面", grade: 1, unit: "Unit 2 My Happy Classroom · 第 08 组" },
  { en: "pencil", zh: "铅笔", grade: 1, unit: "Unit 2 My Happy Classroom · 第 08 组" },
  { en: "kite", zh: "风筝", grade: 1, unit: "Unit 3 Playtime · 第 09 组" },
  { en: "train", zh: "火车", grade: 1, unit: "Unit 3 Playtime · 第 09 组" },
  { en: "boat", zh: "船", grade: 1, unit: "Unit 3 Playtime · 第 09 组" },
  { en: "bike", zh: "自行车", grade: 1, unit: "Unit 3 Playtime · 第 09 组" },
  { en: "top", zh: "陀螺", grade: 1, unit: "Unit 3 Playtime · 第 09 组" },
  { en: "plane", zh: "飞机", grade: 1, unit: "Unit 3 Playtime · 第 10 组" },
  { en: "robot", zh: "机器人", grade: 1, unit: "Unit 3 Playtime · 第 10 组" },
  { en: "doll", zh: "洋娃娃", grade: 1, unit: "Unit 3 Playtime · 第 10 组" },
  { en: "teddy bear", zh: "泰迪熊", grade: 1, unit: "Unit 3 Playtime · 第 10 组" },
  { en: "congkak", zh: "马来播棋", grade: 1, unit: "Unit 3 Playtime · 第 10 组" },
  { en: "car", zh: "汽车", grade: 1, unit: "Unit 3 Playtime · 第 11 组" },
  { en: "key", zh: "钥匙", grade: 1, unit: "Unit 3 Playtime · 第 11 组" },
  { en: "box", zh: "盒子", grade: 1, unit: "Unit 3 Playtime · 第 11 组" },
  { en: "blocks", zh: "积木", grade: 1, unit: "Unit 3 Playtime · 第 11 组" },
  { en: "new", zh: "新的", grade: 1, unit: "Unit 3 Playtime · 第 11 组" },
  { en: "old", zh: "旧的", grade: 1, unit: "Unit 3 Playtime · 第 12 组" },
  { en: "big", zh: "大的", grade: 1, unit: "Unit 3 Playtime · 第 12 组" },
  { en: "small", zh: "小的", grade: 1, unit: "Unit 3 Playtime · 第 12 组" },
  { en: "long", zh: "长的", grade: 1, unit: "Unit 3 Playtime · 第 12 组" },
  { en: "short", zh: "短的", grade: 1, unit: "Unit 3 Playtime · 第 12 组" },
  { en: "fly a kite", zh: "放风筝", grade: 1, unit: "Unit 4 My Fun Day · 第 13 组" },
  { en: "listen to music", zh: "听音乐", grade: 1, unit: "Unit 4 My Fun Day · 第 13 组" },
  { en: "ride a bike", zh: "骑自行车", grade: 1, unit: "Unit 4 My Fun Day · 第 13 组" },
  { en: "play football", zh: "踢足球", grade: 1, unit: "Unit 4 My Fun Day · 第 13 组" },
  { en: "play with friends", zh: "和朋友玩耍", grade: 1, unit: "Unit 4 My Fun Day · 第 13 组" },
  { en: "play hide-and-seek", zh: "玩捉迷藏", grade: 1, unit: "Unit 4 My Fun Day · 第 14 组" },
  { en: "read a book", zh: "读书", grade: 1, unit: "Unit 4 My Fun Day · 第 14 组" },
  { en: "Monday", zh: "星期一", grade: 1, unit: "Unit 4 My Fun Day · 第 14 组" },
  { en: "Tuesday", zh: "星期二", grade: 1, unit: "Unit 4 My Fun Day · 第 14 组" },
  { en: "Wednesday", zh: "星期三", grade: 1, unit: "Unit 4 My Fun Day · 第 14 组" },
  { en: "Thursday", zh: "星期四", grade: 1, unit: "Unit 4 My Fun Day · 第 15 组" },
  { en: "Friday", zh: "星期五", grade: 1, unit: "Unit 4 My Fun Day · 第 15 组" },
  { en: "Saturday", zh: "星期六", grade: 1, unit: "Unit 4 My Fun Day · 第 15 组" },
  { en: "Sunday", zh: "星期日", grade: 1, unit: "Unit 4 My Fun Day · 第 15 组" },
  { en: "watch TV", zh: "看电视", grade: 1, unit: "Unit 4 My Fun Day · 第 15 组" },
  { en: "do homework", zh: "做功课", grade: 1, unit: "Unit 4 My Fun Day · 第 16 组" },
  { en: "play the piano", zh: "弹钢琴", grade: 1, unit: "Unit 4 My Fun Day · 第 16 组" },
  { en: "play chess", zh: "下国际象棋", grade: 1, unit: "Unit 4 My Fun Day · 第 16 组" },
  { en: "draw", zh: "画画", grade: 1, unit: "Unit 4 My Fun Day · 第 16 组" },
  { en: "sing", zh: "唱歌", grade: 1, unit: "Unit 4 My Fun Day · 第 16 组" },
  { en: "bird", zh: "鸟", grade: 1, unit: "Unit 5 Animals Everywhere! · 第 17 组" },
  { en: "monkey", zh: "猴子", grade: 1, unit: "Unit 5 Animals Everywhere! · 第 17 组" },
  { en: "tiger", zh: "老虎", grade: 1, unit: "Unit 5 Animals Everywhere! · 第 17 组" },
  { en: "elephant", zh: "大象", grade: 1, unit: "Unit 5 Animals Everywhere! · 第 17 组" },
  { en: "giraffe", zh: "长颈鹿", grade: 1, unit: "Unit 5 Animals Everywhere! · 第 17 组" },
  { en: "snake", zh: "蛇", grade: 1, unit: "Unit 5 Animals Everywhere! · 第 18 组" },
  { en: "horse", zh: "马", grade: 1, unit: "Unit 5 Animals Everywhere! · 第 18 组" },
  { en: "cow", zh: "奶牛", grade: 1, unit: "Unit 5 Animals Everywhere! · 第 18 组" },
  { en: "sheep", zh: "绵羊", grade: 1, unit: "Unit 5 Animals Everywhere! · 第 18 组" },
  { en: "chicken", zh: "鸡", grade: 1, unit: "Unit 5 Animals Everywhere! · 第 18 组" },
  { en: "duck", zh: "鸭子", grade: 1, unit: "Unit 5 Animals Everywhere! · 第 19 组" },
  { en: "fish", zh: "鱼", grade: 1, unit: "Unit 5 Animals Everywhere! · 第 19 组" },
  { en: "bear", zh: "熊", grade: 1, unit: "Unit 5 Animals Everywhere! · 第 19 组" },
  { en: "lion", zh: "狮子", grade: 1, unit: "Unit 5 Animals Everywhere! · 第 19 组" },
  { en: "rabbit", zh: "兔子", grade: 1, unit: "Unit 5 Animals Everywhere! · 第 19 组" },
  { en: "hamster", zh: "仓鼠", grade: 1, unit: "Unit 5 Animals Everywhere! · 第 20 组" },
  { en: "dog", zh: "狗", grade: 1, unit: "Unit 5 Animals Everywhere! · 第 20 组" },
  { en: "cats", zh: "猫", grade: 1, unit: "Unit 5 Animals Everywhere! · 第 20 组" },
  { en: "spiders", zh: "蜘蛛", grade: 1, unit: "Unit 5 Animals Everywhere! · 第 20 组" },
  { en: "grass", zh: "草", grade: 1, unit: "Unit 5 Animals Everywhere! · 第 20 组" },

  // ===== Grade 2 =====
  { en: "Monday", zh: "星期一", grade: 2, unit: "Unit 5 Free time · 第 1 组" },
  { en: "Tuesday", zh: "星期二", grade: 2, unit: "Unit 5 Free time · 第 1 组" },
  { en: "Wednesday", zh: "星期三", grade: 2, unit: "Unit 5 Free time · 第 1 组" },
  { en: "Thursday", zh: "星期四", grade: 2, unit: "Unit 5 Free time · 第 1 组" },
  { en: "Friday", zh: "星期五", grade: 2, unit: "Unit 5 Free time · 第 1 组" },
  { en: "Saturday", zh: "星期六", grade: 2, unit: "Unit 5 Free time · 第 1 组" },
  { en: "Sunday", zh: "星期日", grade: 2, unit: "Unit 5 Free time · 第 2 组" },
  { en: "go swimming", zh: "去游泳", grade: 2, unit: "Unit 5 Free time · 第 2 组" },
  { en: "play ball", zh: "玩球", grade: 2, unit: "Unit 5 Free time · 第 2 组" },
  { en: "play computer games", zh: "玩电脑游戏", grade: 2, unit: "Unit 5 Free time · 第 2 组" },
  { en: "play football", zh: "踢足球", grade: 2, unit: "Unit 5 Free time · 第 2 组" },
  { en: "sing", zh: "唱歌", grade: 2, unit: "Unit 5 Free time · 第 2 组" },
  { en: "play hide-and-seek", zh: "玩捉迷藏", grade: 2, unit: "Unit 5 Free time · 第 3 组" },
  { en: "watch TV", zh: "看电视", grade: 2, unit: "Unit 5 Free time · 第 3 组" },
  { en: "school", zh: "学校", grade: 2, unit: "Unit 5 Free time · 第 3 组" },
  { en: "lake", zh: "湖", grade: 2, unit: "Unit 5 Free time · 第 3 组" },
  { en: "rabbit", zh: "兔子", grade: 2, unit: "Unit 5 Free time · 第 3 组" },
  { en: "mud", zh: "泥", grade: 2, unit: "Unit 5 Free time · 第 3 组" },
  { en: "ducks", zh: "鸭子", grade: 2, unit: "Unit 5 Free time · 第 4 组" },
  { en: "ride my bike", zh: "骑自行车", grade: 2, unit: "Unit 5 Free time · 第 4 组" },
  { en: "play with toys", zh: "玩玩具", grade: 2, unit: "Unit 5 Free time · 第 4 组" },
  { en: "sleep", zh: "睡觉", grade: 2, unit: "Unit 5 Free time · 第 4 组" },
  { en: "teacher", zh: "老师", grade: 2, unit: "Unit 5 Free time · 第 4 组" },
  { en: "friends", zh: "朋友", grade: 2, unit: "Unit 5 Free time · 第 4 组" },
  { en: "have fun", zh: "玩得开心", grade: 2, unit: "Unit 5 Free time · 第 5 组" },
  { en: "eat healthy food", zh: "吃健康食物", grade: 2, unit: "Unit 5 Free time · 第 5 组" },
  { en: "keep fit", zh: "保持健康", grade: 2, unit: "Unit 5 Free time · 第 5 组" },
  { en: "do sport", zh: "做运动", grade: 2, unit: "Unit 5 Free time · 第 5 组" },
  { en: "learn new things", zh: "学习新事物", grade: 2, unit: "Unit 5 Free time · 第 5 组" },
  { en: "read books", zh: "读书", grade: 2, unit: "Unit 5 Free time · 第 5 组" },
  { en: "week", zh: "星期", grade: 2, unit: "Unit 5 Free time · 第 6 组" },
  { en: "weekend", zh: "周末", grade: 2, unit: "Unit 5 Free time · 第 6 组" },
  { en: "football match", zh: "足球比赛", grade: 2, unit: "Unit 5 Free time · 第 6 组" },
  { en: "brother", zh: "兄弟", grade: 2, unit: "Unit 5 Free time · 第 6 组" },
  { en: "mum", zh: "妈妈", grade: 2, unit: "Unit 5 Free time · 第 6 组" },
  { en: "jumps", zh: "跳", grade: 2, unit: "Unit 5 Free time · 第 6 组" },
  { en: "bathroom", zh: "浴室", grade: 2, unit: "Unit 6 The old house · 第 1 组" },
  { en: "bedroom", zh: "卧室", grade: 2, unit: "Unit 6 The old house · 第 1 组" },
  { en: "living room", zh: "客厅", grade: 2, unit: "Unit 6 The old house · 第 1 组" },
  { en: "hall", zh: "门厅", grade: 2, unit: "Unit 6 The old house · 第 1 组" },
  { en: "dining room", zh: "饭厅", grade: 2, unit: "Unit 6 The old house · 第 1 组" },
  { en: "kitchen", zh: "厨房", grade: 2, unit: "Unit 6 The old house · 第 1 组" },
  { en: "stairs", zh: "楼梯", grade: 2, unit: "Unit 6 The old house · 第 2 组" },
  { en: "cellar", zh: "地下室", grade: 2, unit: "Unit 6 The old house · 第 2 组" },
  { en: "house", zh: "房子", grade: 2, unit: "Unit 6 The old house · 第 2 组" },
  { en: "door", zh: "门", grade: 2, unit: "Unit 6 The old house · 第 2 组" },
  { en: "monster", zh: "怪兽", grade: 2, unit: "Unit 6 The old house · 第 2 组" },
  { en: "cat", zh: "猫", grade: 2, unit: "Unit 6 The old house · 第 2 组" },
  { en: "spider", zh: "蜘蛛", grade: 2, unit: "Unit 6 The old house · 第 3 组" },
  { en: "crocodiles", zh: "鳄鱼", grade: 2, unit: "Unit 6 The old house · 第 3 组" },
  { en: "snake", zh: "蛇", grade: 2, unit: "Unit 6 The old house · 第 3 组" },
  { en: "lizard", zh: "蜥蜴", grade: 2, unit: "Unit 6 The old house · 第 3 组" },
  { en: "tigers", zh: "老虎", grade: 2, unit: "Unit 6 The old house · 第 3 组" },
  { en: "garden", zh: "花园", grade: 2, unit: "Unit 6 The old house · 第 3 组" },
  { en: "park", zh: "公园", grade: 2, unit: "Unit 6 The old house · 第 4 组" },
  { en: "bikes", zh: "自行车", grade: 2, unit: "Unit 6 The old house · 第 4 组" },
  { en: "dogs", zh: "狗", grade: 2, unit: "Unit 6 The old house · 第 4 组" },
  { en: "plane", zh: "飞机", grade: 2, unit: "Unit 6 The old house · 第 4 组" },
  { en: "rats", zh: "老鼠", grade: 2, unit: "Unit 6 The old house · 第 4 组" },
  { en: "polar region", zh: "极地", grade: 2, unit: "Unit 6 The old house · 第 5 组" },
  { en: "ocean", zh: "海洋", grade: 2, unit: "Unit 6 The old house · 第 5 组" },
  { en: "jungle", zh: "丛林", grade: 2, unit: "Unit 6 The old house · 第 5 组" },
  { en: "desert", zh: "沙漠", grade: 2, unit: "Unit 6 The old house · 第 5 组" },
  { en: "mountains", zh: "山脉", grade: 2, unit: "Unit 6 The old house · 第 5 组" },
  { en: "sand", zh: "沙", grade: 2, unit: "Unit 6 The old house · 第 5 组" },
  { en: "parrot", zh: "鹦鹉", grade: 2, unit: "Unit 6 The old house · 第 6 组" },
  { en: "camel", zh: "骆驼", grade: 2, unit: "Unit 6 The old house · 第 6 组" },
  { en: "goat", zh: "山羊", grade: 2, unit: "Unit 6 The old house · 第 6 组" },
  { en: "polar bear", zh: "北极熊", grade: 2, unit: "Unit 6 The old house · 第 6 组" },
  { en: "shark", zh: "鲨鱼", grade: 2, unit: "Unit 6 The old house · 第 6 组" },
  { en: "penguin", zh: "企鹅", grade: 2, unit: "Unit 6 The old house · 第 6 组" },
  { en: "jeans", zh: "牛仔裤", grade: 2, unit: "Unit 7 Get dressed! · 第 1 组" },
  { en: "sweater", zh: "毛衣", grade: 2, unit: "Unit 7 Get dressed! · 第 1 组" },
  { en: "jacket", zh: "夹克", grade: 2, unit: "Unit 7 Get dressed! · 第 1 组" },
  { en: "skirt", zh: "裙子", grade: 2, unit: "Unit 7 Get dressed! · 第 1 组" },
  { en: "shorts", zh: "短裤", grade: 2, unit: "Unit 7 Get dressed! · 第 1 组" },
  { en: "cap", zh: "鸭舌帽", grade: 2, unit: "Unit 7 Get dressed! · 第 1 组" },
  { en: "shoes", zh: "鞋子", grade: 2, unit: "Unit 7 Get dressed! · 第 2 组" },
  { en: "socks", zh: "袜子", grade: 2, unit: "Unit 7 Get dressed! · 第 2 组" },
  { en: "T-shirt", zh: "T恤", grade: 2, unit: "Unit 7 Get dressed! · 第 2 组" },
  { en: "trousers", zh: "长裤", grade: 2, unit: "Unit 7 Get dressed! · 第 2 组" },
  { en: "hat", zh: "帽子", grade: 2, unit: "Unit 7 Get dressed! · 第 2 组" },
  { en: "coat", zh: "外套", grade: 2, unit: "Unit 7 Get dressed! · 第 2 组" },
  { en: "helmet", zh: "头盔", grade: 2, unit: "Unit 7 Get dressed! · 第 3 组" },
  { en: "trainers", zh: "运动鞋", grade: 2, unit: "Unit 7 Get dressed! · 第 3 组" },
  { en: "cotton", zh: "棉花", grade: 2, unit: "Unit 7 Get dressed! · 第 3 组" },
  { en: "leather", zh: "皮革", grade: 2, unit: "Unit 7 Get dressed! · 第 3 组" },
  { en: "wool", zh: "羊毛", grade: 2, unit: "Unit 7 Get dressed! · 第 3 组" },
  { en: "sheep", zh: "绵羊", grade: 2, unit: "Unit 7 Get dressed! · 第 3 组" },
  { en: "cows", zh: "奶牛", grade: 2, unit: "Unit 7 Get dressed! · 第 4 组" },
  { en: "plants", zh: "植物", grade: 2, unit: "Unit 7 Get dressed! · 第 4 组" },
  { en: "red", zh: "红色", grade: 2, unit: "Unit 7 Get dressed! · 第 4 组" },
  { en: "blue", zh: "蓝色", grade: 2, unit: "Unit 7 Get dressed! · 第 4 组" },
  { en: "green", zh: "绿色", grade: 2, unit: "Unit 7 Get dressed! · 第 4 组" },
  { en: "black", zh: "黑色", grade: 2, unit: "Unit 7 Get dressed! · 第 4 组" },
  { en: "brown", zh: "棕色", grade: 2, unit: "Unit 7 Get dressed! · 第 5 组" },
  { en: "cool", zh: "凉爽的", grade: 2, unit: "Unit 7 Get dressed! · 第 5 组" },
  { en: "strong", zh: "结实的", grade: 2, unit: "Unit 7 Get dressed! · 第 5 组" },
  { en: "warm", zh: "暖和的", grade: 2, unit: "Unit 7 Get dressed! · 第 5 组" },
  { en: "sandwiches", zh: "三明治", grade: 2, unit: "Unit 7 Get dressed! · 第 5 组" },
  { en: "ball", zh: "球", grade: 2, unit: "Unit 7 Get dressed! · 第 5 组" },
  { en: "clothes", zh: "衣服", grade: 2, unit: "Unit 7 Get dressed! · 第 6 组" },
  { en: "wear", zh: "穿着", grade: 2, unit: "Unit 7 Get dressed! · 第 6 组" },
  { en: "stop", zh: "停下", grade: 2, unit: "Unit 7 Get dressed! · 第 6 组" },
  { en: "riding a pony", zh: "骑小马", grade: 2, unit: "Unit 7 Get dressed! · 第 6 组" },

  // ===== Grade 3 =====
  { en: "straight hair", zh: "直发", grade: 3, unit: "Module 1 Welcome! · 第 1 组" },
  { en: "curly hair", zh: "卷发", grade: 3, unit: "Module 1 Welcome! · 第 1 组" },
  { en: "blonde hair", zh: "金发", grade: 3, unit: "Module 1 Welcome! · 第 1 组" },
  { en: "purple", zh: "紫色", grade: 3, unit: "Module 1 Welcome! · 第 1 组" },
  { en: "shells", zh: "贝壳", grade: 3, unit: "Module 1 Welcome! · 第 1 组" },
  { en: "jigsaw puzzles", zh: "拼图", grade: 3, unit: "Module 1 Welcome! · 第 1 组" },
  { en: "teddy bears", zh: "泰迪熊", grade: 3, unit: "Module 1 Welcome! · 第 2 组" },
  { en: "do karate", zh: "练空手道", grade: 3, unit: "Module 1 Welcome! · 第 2 组" },
  { en: "dive", zh: "潜水", grade: 3, unit: "Module 1 Welcome! · 第 2 组" },
  { en: "paint", zh: "画画", grade: 3, unit: "Module 1 Welcome! · 第 2 组" },
  { en: "brown eyes", zh: "棕色眼睛", grade: 3, unit: "Module 1 Welcome! · 第 2 组" },
  { en: "big teeth", zh: "大牙齿", grade: 3, unit: "Module 1 Welcome! · 第 2 组" },
  { en: "dad", zh: "爸爸", grade: 3, unit: "Module 1 Welcome! · 第 3 组" },
  { en: "mum", zh: "妈妈", grade: 3, unit: "Module 1 Welcome! · 第 3 组" },
  { en: "brother", zh: "兄弟", grade: 3, unit: "Module 1 Welcome! · 第 3 组" },
  { en: "sister", zh: "姐妹", grade: 3, unit: "Module 1 Welcome! · 第 3 组" },
  { en: "dog", zh: "狗", grade: 3, unit: "Module 1 Welcome! · 第 3 组" },
  { en: "football", zh: "足球", grade: 3, unit: "Module 1 Welcome! · 第 3 组" },
  { en: "basketball", zh: "篮球", grade: 3, unit: "Module 1 Welcome! · 第 4 组" },
  { en: "sing", zh: "唱歌", grade: 3, unit: "Module 1 Welcome! · 第 4 组" },
  { en: "dance", zh: "跳舞", grade: 3, unit: "Module 1 Welcome! · 第 4 组" },
  { en: "long hair", zh: "长发", grade: 3, unit: "Module 1 Welcome! · 第 4 组" },
  { en: "brown hair", zh: "棕色头发", grade: 3, unit: "Module 1 Welcome! · 第 4 组" },
  { en: "house", zh: "房子", grade: 3, unit: "Module 1 Welcome! · 第 4 组" },
  { en: "do my homework", zh: "做功课", grade: 3, unit: "Module 2 Every day · 第 1 组" },
  { en: "brush my teeth", zh: "刷牙", grade: 3, unit: "Module 2 Every day · 第 1 组" },
  { en: "have a shower", zh: "淋浴", grade: 3, unit: "Module 2 Every day · 第 1 组" },
  { en: "get dressed", zh: "穿衣服", grade: 3, unit: "Module 2 Every day · 第 1 组" },
  { en: "comb my hair", zh: "梳头发", grade: 3, unit: "Module 2 Every day · 第 1 组" },
  { en: "take the bus", zh: "乘巴士", grade: 3, unit: "Module 2 Every day · 第 1 组" },
  { en: "drive", zh: "开车", grade: 3, unit: "Module 2 Every day · 第 2 组" },
  { en: "walk", zh: "步行", grade: 3, unit: "Module 2 Every day · 第 2 组" },
  { en: "take the train", zh: "乘火车", grade: 3, unit: "Module 2 Every day · 第 2 组" },
  { en: "firefighter", zh: "消防员", grade: 3, unit: "Module 2 Every day · 第 2 组" },
  { en: "lifeguard", zh: "救生员", grade: 3, unit: "Module 2 Every day · 第 2 组" },
  { en: "dentist", zh: "牙医", grade: 3, unit: "Module 2 Every day · 第 2 组" },
  { en: "pilot", zh: "飞行员", grade: 3, unit: "Module 2 Every day · 第 3 组" },
  { en: "farmer", zh: "农夫", grade: 3, unit: "Module 2 Every day · 第 3 组" },
  { en: "photographer", zh: "摄影师", grade: 3, unit: "Module 2 Every day · 第 3 组" },
  { en: "take photos", zh: "拍照", grade: 3, unit: "Module 2 Every day · 第 3 组" },
  { en: "fly a helicopter", zh: "驾驶直升机", grade: 3, unit: "Module 2 Every day · 第 3 组" },
  { en: "grow fruit and vegetables", zh: "种植蔬果", grade: 3, unit: "Module 2 Every day · 第 3 组" },
  { en: "singer", zh: "歌手", grade: 3, unit: "Module 2 Every day · 第 4 组" },
  { en: "musician", zh: "音乐家", grade: 3, unit: "Module 2 Every day · 第 4 组" },
  { en: "chef", zh: "厨师", grade: 3, unit: "Module 2 Every day · 第 4 组" },
  { en: "doctor", zh: "医生", grade: 3, unit: "Module 2 Every day · 第 4 组" },
  { en: "hospital", zh: "医院", grade: 3, unit: "Module 2 Every day · 第 4 组" },
  { en: "restaurant", zh: "餐馆", grade: 3, unit: "Module 2 Every day · 第 4 组" },
  { en: "playing the guitar", zh: "弹吉他", grade: 3, unit: "Module 3 Right now · 第 1 组" },
  { en: "playing volleyball", zh: "打排球", grade: 3, unit: "Module 3 Right now · 第 1 组" },
  { en: "playing tennis", zh: "打网球", grade: 3, unit: "Module 3 Right now · 第 1 组" },
  { en: "hitting the ball", zh: "击球", grade: 3, unit: "Module 3 Right now · 第 1 组" },
  { en: "throwing the ball", zh: "抛球", grade: 3, unit: "Module 3 Right now · 第 1 组" },
  { en: "making a cake", zh: "做蛋糕", grade: 3, unit: "Module 3 Right now · 第 1 组" },
  { en: "cleaning", zh: "打扫", grade: 3, unit: "Module 3 Right now · 第 2 组" },
  { en: "doing the washing-up", zh: "洗碗", grade: 3, unit: "Module 3 Right now · 第 2 组" },
  { en: "watering the plants", zh: "给植物浇水", grade: 3, unit: "Module 3 Right now · 第 2 组" },
  { en: "making the bed", zh: "整理床铺", grade: 3, unit: "Module 3 Right now · 第 2 组" },
  { en: "running", zh: "跑步", grade: 3, unit: "Module 3 Right now · 第 2 组" },
  { en: "dancing", zh: "跳舞", grade: 3, unit: "Module 3 Right now · 第 2 组" },
  { en: "exercising", zh: "做运动", grade: 3, unit: "Module 3 Right now · 第 3 组" },
  { en: "playing baseball", zh: "打棒球", grade: 3, unit: "Module 3 Right now · 第 3 组" },
  { en: "skateboarding", zh: "玩滑板", grade: 3, unit: "Module 3 Right now · 第 3 组" },
  { en: "playing table tennis", zh: "打乒乓球", grade: 3, unit: "Module 3 Right now · 第 3 组" },
  { en: "doing gymnastics", zh: "做体操", grade: 3, unit: "Module 3 Right now · 第 3 组" },
  { en: "bat", zh: "球棒", grade: 3, unit: "Module 3 Right now · 第 3 组" },
  { en: "sandwich", zh: "三明治", grade: 3, unit: "Module 3 Right now · 第 4 组" },
  { en: "watching TV", zh: "看电视", grade: 3, unit: "Module 3 Right now · 第 4 组" },
  { en: "park", zh: "公园", grade: 3, unit: "Module 3 Right now · 第 4 组" },
  { en: "kitchen", zh: "厨房", grade: 3, unit: "Module 3 Right now · 第 4 组" },
  { en: "catching the ball", zh: "接球", grade: 3, unit: "Module 3 Right now · 第 4 组" },
  { en: "sport", zh: "体育运动", grade: 3, unit: "Module 3 Right now · 第 4 组" },
  { en: "autumn", zh: "秋天", grade: 3, unit: "Module 4 Year in, year out · 第 1 组" },
  { en: "winter", zh: "冬天", grade: 3, unit: "Module 4 Year in, year out · 第 1 组" },
  { en: "spring", zh: "春天", grade: 3, unit: "Module 4 Year in, year out · 第 1 组" },
  { en: "summer", zh: "夏天", grade: 3, unit: "Module 4 Year in, year out · 第 1 组" },
  { en: "tree", zh: "树", grade: 3, unit: "Module 4 Year in, year out · 第 1 组" },
  { en: "snowman", zh: "雪人", grade: 3, unit: "Module 4 Year in, year out · 第 1 组" },
  { en: "flower", zh: "花", grade: 3, unit: "Module 4 Year in, year out · 第 2 组" },
  { en: "beach", zh: "海滩", grade: 3, unit: "Module 4 Year in, year out · 第 2 组" },
  { en: "snowing", zh: "下雪", grade: 3, unit: "Module 4 Year in, year out · 第 2 组" },
  { en: "raining", zh: "下雨", grade: 3, unit: "Module 4 Year in, year out · 第 2 组" },
  { en: "sunny", zh: "晴朗的", grade: 3, unit: "Module 4 Year in, year out · 第 2 组" },
  { en: "cold", zh: "寒冷的", grade: 3, unit: "Module 4 Year in, year out · 第 2 组" },
  { en: "January", zh: "一月", grade: 3, unit: "Module 4 Year in, year out · 第 3 组" },
  { en: "February", zh: "二月", grade: 3, unit: "Module 4 Year in, year out · 第 3 组" },
  { en: "March", zh: "三月", grade: 3, unit: "Module 4 Year in, year out · 第 3 组" },
  { en: "April", zh: "四月", grade: 3, unit: "Module 4 Year in, year out · 第 3 组" },
  { en: "May", zh: "五月", grade: 3, unit: "Module 4 Year in, year out · 第 3 组" },
  { en: "June", zh: "六月", grade: 3, unit: "Module 4 Year in, year out · 第 3 组" },
  { en: "July", zh: "七月", grade: 3, unit: "Module 4 Year in, year out · 第 4 组" },
  { en: "August", zh: "八月", grade: 3, unit: "Module 4 Year in, year out · 第 4 组" },
  { en: "September", zh: "九月", grade: 3, unit: "Module 4 Year in, year out · 第 4 组" },
  { en: "October", zh: "十月", grade: 3, unit: "Module 4 Year in, year out · 第 4 组" },
  { en: "November", zh: "十一月", grade: 3, unit: "Module 4 Year in, year out · 第 4 组" },
  { en: "December", zh: "十二月", grade: 3, unit: "Module 4 Year in, year out · 第 4 组" },
  { en: "door", zh: "门", grade: 3, unit: "Module 5 My new house · 第 1 组" },
  { en: "floor", zh: "地板", grade: 3, unit: "Module 5 My new house · 第 1 组" },
  { en: "upstairs", zh: "楼上", grade: 3, unit: "Module 5 My new house · 第 1 组" },
  { en: "downstairs", zh: "楼下", grade: 3, unit: "Module 5 My new house · 第 1 组" },
  { en: "behind", zh: "在后面", grade: 3, unit: "Module 5 My new house · 第 1 组" },
  { en: "in front of", zh: "在前面", grade: 3, unit: "Module 5 My new house · 第 1 组" },
  { en: "cupboard", zh: "橱柜", grade: 3, unit: "Module 5 My new house · 第 2 组" },
  { en: "armchair", zh: "扶手椅", grade: 3, unit: "Module 5 My new house · 第 2 组" },
  { en: "bookcase", zh: "书架", grade: 3, unit: "Module 5 My new house · 第 2 组" },
  { en: "fridge", zh: "冰箱", grade: 3, unit: "Module 5 My new house · 第 2 组" },
  { en: "hall", zh: "门厅", grade: 3, unit: "Module 5 My new house · 第 2 组" },
  { en: "wardrobe", zh: "衣柜", grade: 3, unit: "Module 5 My new house · 第 2 组" },
  { en: "garden", zh: "花园", grade: 3, unit: "Module 5 My new house · 第 3 组" },
  { en: "slippers", zh: "拖鞋", grade: 3, unit: "Module 5 My new house · 第 3 组" },
  { en: "cushion", zh: "靠垫", grade: 3, unit: "Module 5 My new house · 第 3 组" },
  { en: "dining room", zh: "饭厅", grade: 3, unit: "Module 5 My new house · 第 3 组" },
  { en: "mat", zh: "垫子", grade: 3, unit: "Module 5 My new house · 第 3 组" },
  { en: "wall", zh: "墙壁", grade: 3, unit: "Module 5 My new house · 第 3 组" },
  { en: "coat", zh: "外套", grade: 3, unit: "Module 5 My new house · 第 4 组" },
  { en: "trainers", zh: "运动鞋", grade: 3, unit: "Module 5 My new house · 第 4 组" },
  { en: "socks", zh: "袜子", grade: 3, unit: "Module 5 My new house · 第 4 组" },
  { en: "shirt", zh: "衬衫", grade: 3, unit: "Module 5 My new house · 第 4 组" },
  { en: "table", zh: "桌子", grade: 3, unit: "Module 5 My new house · 第 4 组" },
  { en: "bedroom", zh: "卧室", grade: 3, unit: "Module 5 My new house · 第 4 组" },
];

const WordBank = (() => {
  function shuffle(arr) {
    const copy = arr.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function getPool(gradeKey) {
    const filtered =
      gradeKey === "all"
        ? RAW_WORD_BANK
        : RAW_WORD_BANK.filter((w) => String(w.grade) === String(gradeKey));

    // Deduplicate by lowercase English word
    const seen = new Set();
    const out = [];
    for (const item of filtered) {
      const key = item.en.trim().toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        out.push(item);
      }
    }
    return out;
  }

  function createSession(gradeKey) {
    const pool = getPool(gradeKey);
    let deck = shuffle(pool);
    let cursor = 0;

    function nextQuestion() {
      if (cursor >= deck.length) {
        deck = shuffle(pool);
        cursor = 0;
      }
      const target = deck[cursor++];
      const usedZh = new Set([target.zh]);
      const distractors = [];
      const candidates = shuffle(pool);

      for (const c of candidates) {
        if (distractors.length >= 3) break;
        if (c.en.toLowerCase() === target.en.toLowerCase()) continue;
        if (usedZh.has(c.zh)) continue;
        usedZh.add(c.zh);
        distractors.push(c.zh);
      }

      const options = shuffle([
        { label: target.zh, isCorrect: true },
        ...distractors.map((label) => ({ label, isCorrect: false })),
      ]);

      return {
        word: target,
        options,
      };
    }

    return {
      totalCount: pool.length,
      nextQuestion,
    };
  }

  return {
    getPool,
    createSession,
    countLabel(gradeKey) {
      const n = getPool(gradeKey).length;
      if (gradeKey === "all") return `已收录 ${n} 个 1–3 年级精选英文词`;
      return `已收录 ${n} 个${gradeKey}年级英文词`;
    },
  };
})();
