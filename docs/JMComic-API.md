# JMComic 接口文档（App API / Web 端）

> 提取自 [hect0x7/JMComic-Crawler-Python](https://github.com/hect0x7/JMComic-Crawler-Python)
> 基线提交：`47daf94d99d72342b33267940b43395861767d24`（2026-12-15）
> 提取日期：2026-12-23
> 说明：本文档由源码静态提取，覆盖 `JmApiClient`（移动端 App API，默认客户端）与 `JmHtmlClient`（网页端）全部已实现接口。接口由第三方非官方项目逆向维护，字段与域名可能随服务端更新变化。

---

## 1. 客户端总览

| 客户端 | `impl` 值 | 基址 | 特点 |
| --- | --- | --- | --- |
| 移动端 App API | `api`（默认） | `https://{DOMAIN_API_LIST 随机一项}` | 响应 AES 加密、不限 IP、兼容性好 |
| 网页端 | `html` | `https://{网页域名}` | 返回 HTML 页面或明文 AJAX JSON、限制 IP 地区但效率高 |

- 配置入口：`client.impl`（`option.yml`），异步客户端 `client.async_impl`（默认跟随 `impl`）。
- `JmModuleConfig.FLAG_API_CLIENT_AUTO_UPDATE_DOMAIN = True`：App 客户端初始化时自动拉取最新 API 域名列表。
- 两种客户端共享统一的业务方法接口（见第 7 节），部分方法仅移动端支持，调用会抛出 `NotImplementedError`。

---

## 2. 移动端 App API（`impl: api`）

### 2.1 域名

内置 API 域名（随机排序）：

```
www.cdnutc.club
www.cdnutc.cc
www.cdngwc.net
www.cdngwc.club
www.cdnutc.me
```

API 域名自动更新服务器（任一可用即取回新列表）：

```
https://rup4a04-c01.tos-ap-southeast-1.bytepluses.com/newsvr-2025.txt
https://rup4a04-c02.tos-cn-hongkong.bytepluses.com/newsvr-2025.txt
https://rup4a04-c03.tos-cn-beijing.bytepluses.com.cn/newsvr-2025.txt
```

域名服务器响应解密流程：

1. 文本去掉开头非 ASCII 字符；
2. `decode_resp_data(text, '', 'diosfjckwpqpdfjkvnqQjsik')`（Base64 → AES-ECB，密钥为 `md5(ts + secret)`，此处 `ts=''`）；
3. JSON 解析后取 `Server` 字段作为新域名列表。

图片域名（随机排序）：

```
cdn-msp.jmdanjonproxy.vip
cdn-msp2.jmdanjonproxy.vip
cdn-msp.jmdanjonproxy.xyz
cdn-msp12.jmdanjonproxy.xyz
cdn-msp.jmapiproxy3.cc
cdn-msp2.jmapiproxy3.cc
cdn-msp.jmapiproxy1.cc
cdn-msp.jmapiproxy2.cc
```

`GET /setting` 返回的 `img_host` 会被去重并前置到图片域名列表首位。

### 2.2 公共请求头

默认模板（`APP_HEADERS_TEMPLATE`）：

```http
Accept-Encoding: gzip, deflate
user-agent: Mozilla/5.0 (Linux; Android 9; V1938CT Build/PQ3A.190705.11211812; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/91.0.4472.114 Safari/537.36
```

每个请求动态追加：

```http
token: md5(f"{ts}{secret}")
tokenparam: f"{ts},{app_version}"
```

- 默认 `secret = '185Hcomic3PAPP7R'`，`app_version = '2.1.15'`（可由 `/setting` 返回的 `jm3_version` 动态更新）。
- 例外：`/chapter_view_template` 使用 `secret = '18comicAPPContent'` 且每次使用当前时间戳。
- `/setting` 不走固定时间戳缓存（避免提前锁死版本号），其余接口默认可复用固定 `ts/token/tokenparam`（`FLAG_USE_FIX_TIMESTAMP = True`）。
- 登录后（`jwttoken` 非空）除 `/login` 外的请求自动附加：

```http
Authorization: Bearer {jwttoken}
```

- 必须携带 cookies（`FLAG_API_CLIENT_REQUIRE_COOKIES = True`），客户端初始化时先请求一次 `/setting` 获取并缓存 cookies；否则部分接口会被重定向到「禁漫娘」页。

### 2.3 响应格式与解密

原始响应（HTTP 200）：

```json
{"code": 200, "data": "<base64 密文字符串>"}
```

- 外层 `code == 200` 表示成功，否则失败（`is_success = http_code == 200 && json.code == 200`）。
- `data` 解密步骤（`JmCryptoTool.decode_resp_data`）：
  1. Base64 解码；
  2. AES-ECB 解密，key = `md5(f"{ts}{data_secret}").hexdigest().encode('utf-8')`，默认 `data_secret = '185Hcomic3PAPP7R'`；
  3. 去除 PKCS7 padding（`data[:-data[-1]]`）；
  4. UTF-8 解码得到 JSON 字符串。
- `ts` 必须与本次请求 `tokenparam` 中的时间戳一致。
- 特殊响应：`/album_sertracking` 等接口的 `data` 可能直接返回原生布尔值或非 ASCII 明文字符串，此时跳过解密直接使用。
- 请求体编码：POST 接口使用表单 `application/x-www-form-urlencoded`（`requests` 的 `data=`）。
- 响应解析容错：先正则提取 `{...}` 再解析 JSON（`pattern_api_response_json_object`）。

### 2.4 登录态与错误判定

- 会话失效（`is_auth_expired`）判定：HTTP 401 或外层 `code == 401`，且满足以下之一：
  1. 解密后 `data` 为 `{"type": "auth_fail"}`（如 `/favorite`、`/tags_favorite`）；
  2. 解密后 `{"status": "fail", "msg": "..."}` 且 `msg` 含 `請先登入`、`请先登入`、`请先登录`、`尚未登入`、`尚未登录`；
  3. 明文 `data == []` 且外层 `errorMsg == 'Authentication fail.'`（如 `/watch_list` 网关鉴权拦截）。
- 写操作响应校验（`_check_user_action`）：`data` 为空视作成功；否则检查解密字典的 `status`（`ok`/`success`/`1`）、`code`（`200`）、`error` 字段。
- 重试判定：HTTP 5xx 触发重试；除 `/chapter_view_template` 外非 JSON 响应触发重试；`/chapter` 返回 `name` 存在但 `images` 为空时触发切换域名重试。
- 写接口（点赞、收藏、评论、签到、建夹、删评等）强制 `retry_times=0`，避免非幂等重放。

### 2.5 接口清单

所有路径拼接到 API 域名后，例如 `https://{domain}/setting`。除特别注明外均需携带 2.2 节公共请求头。

#### 2.5.1 配置与系统

| 方法 | 路径 | 参数 | 说明 / 返回 |
| --- | --- | --- | --- |
| GET | `/setting` | 无 | App 配置。`model_data` 含 `img_host`（最新图床域名）、`jm3_version`（最新 App 版本号）；响应同时下发 cookies |

#### 2.5.2 发现 / 搜索 / 分类

| 方法 | 路径 | 参数（query） | 说明 / 返回 |
| --- | --- | --- | --- |
| GET | `/search` | `main_tag`、`search_query`、`page`、`o`、`t`、可选 `y`、`m` | 搜索。`main_tag`：0 站内 / 1 作品 / 2 作者 / 3 标签 / 4 角色；`o` 排序（`mr` 最新、`old` 最旧、`mv` 观看、`mp` 图片数、`tf` 喜欢、`tr` 评分、`md` 评论）；`t` 服务端已忽略；按年月筛选用 `y`、`m`。返回 `{search_query, total, content: [albumItem...], redirect_aid?}`；搜索车号时返回 `redirect_aid` 并跳转本子详情 |
| GET | `/categories/filter` | `page`、`order`（固定空串）、`c`、`o` | 分类 / 排行。`c`：主分类，若传 `sub_category` 且非 `all` 则拼接为 `{category}_{sub_category}`；`o`：`order_by`，当 `time != 'a'` 时为 `{order_by}_{time}`（如 `mv_m` 月榜、`mv_w` 周榜、`mv_t` 日榜）。返回搜索页结构 `{total, content}` |
| GET | `/categories` | 无 | 仅移动端。返回原始分类目录与推荐区块字典 |
| GET | `/hot_tags` | 无 | 热门标签字符串数组 |
| GET | `/latest` | `page`（从 0 开始，代码传 `page-1`） | 最新更新本子数组（直接返回 `list[albumItem]`） |
| GET | `/random_recommend` | 无 | 仅移动端。随机推荐本子数组（`list[albumItem]`） |
| GET | `/serialization` | `type`（`all`/`manga`/`hanman`）、`date`（默认 `'0'` 表示已完结）、`page`（从 1 开始） | 连载更新。返回 `{list, total}`；无数据时为 `[]` 或 `{"error": "沒有資料"}` |
| GET | `/week` | 无 | 每周必看专题。返回 `{categories: [{id,title,time}], type: [{id,title}]}` |
| GET | `/week/filter` | `id`（期数 ID，可空串）、`type`（`manga` 日漫 / `another` 其他）、`page` | 每周必看列表。返回 `{list, total}` |

#### 2.5.3 本子 / 章节 / 图片

| 方法 | 路径 | 参数 | 说明 / 返回 |
| --- | --- | --- | --- |
| GET | `/album` | `id` | 本子详情（详见 2.6.1）。若返回的 `series_id` 非 `0`/空/自身，视为传入了章节 ID，自动用 `series_id` 重新请求 |
| GET | `/chapter` | `id` | 章节详情（详见 2.6.2） |
| GET | `/chapter_view_template` | `id`（photo_id）、`mode=vertical`、`page=0`、`app_img_shunt=1`、`express=off`、`v={timestamp}` | 返回 HTML（非 JSON），用正则 `var scramble_id = (\d+);` 提取图片分割 ID；失败时回退 `220980`。该接口使用 `secret = 18comicAPPContent` |

图片 URL 由 `/chapter` 返回的 `images` 文件名与随机图片域名拼出：

```
https://{image_domain}/media/photos/{photo_id}/{image_name}
```

图片请求附加头：

```http
Accept: image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8
X-Requested-With: com.JMComic3.app
Referer: https://{DOMAIN_API_LIST[0]}
Accept-Language: zh-CN,zh;q=0.9,en-US;q=0.8,en;q=0.7
```

#### 2.5.4 账号与用户操作

| 方法 | 路径 | 参数（POST 为表单） | 说明 / 返回 |
| --- | --- | --- | --- |
| POST | `/login` | `username`、`password` | 登录。请求时剥离旧 `AVS` cookie；成功响应 `res_data` 含 `uid`、`username`、`email`、`s`（AVS）、`jwttoken` 等；客户端保存响应 cookies 并追加 `AVS` |
| POST | `/like` | `id`（本子 ID） | 点赞本子（写接口，不重试） |
| GET | `/watch_list` | `page`（从 1 开始） | 观看历史。返回 `list[albumItem]` 或 `{list, total}` |
| POST | `/watch_list` | `id`（本子 ID） | 从观看历史移除（不重试） |
| POST | `/album_tracking` | `page`（从 1 开始） | 追更列表。返回 `item`/`list`/`content` 条目数组与 `totalCnt`/`total` |
| GET | `/album_sertracking` | `id`（本子 ID） | 查询系列追更状态，返回原生布尔值（单本 `series_id=0` 服务端恒返回 false） |
| POST | `/album_sertracking` | `id`（本子 ID） | 翻转追更状态（不重试） |
| GET | `/useredit/{user_id}` | 路径参数 `user_id` | 用户资料字典（解析时剔除 `password`、`password_confirm`） |
| GET | `/tags_favorite` | 无 | 收藏标签列表（`list` 或字符串数组，元素取 `tag`/`name`） |
| POST | `/tags_favorite_update` | `type`（`add`/`remove`）、`tags`（逗号分隔） | 添加 / 移除收藏标签（不重试） |
| POST | `/favorite` | `aid` | 切换本子收藏状态（Toggle，不重试）。返回 `{status:"ok", msg, type:"add"|"remove"}` |
| GET | `/favorite` | `page`、`folder_id`（默认 `'0'`）、`o`（`mr` 收藏时间 / `mp` 更新时间） | 收藏夹列表（详见 2.6.4） |
| POST | `/favorite_folder` | `type` + 字段：`add`→`folder_name`；`edit`→`folder_id`、`folder_name`；`del`→`folder_id`；`move`→`folder_id`、`aid` | 收藏夹管理统一写入口。返回 `{status, msg}`；`add` 不重试；`del` 要求收藏夹为空；`move` 不接受 `folder_id=0` |
| GET | `/daily` | `user_id` | 每日签到信息与日历打卡记录（`res_data` 含 `daily_id` 等） |
| POST | `/daily_chk` | `user_id`、`daily_id`、可选 `date`（补签日期） | 每日签到 / 补签（不重试）。`res_data` 仅含 `msg`：成功含 `Jcoin`/`EXP`/`成功` 等关键字，或 `status=ok`；重复签到含「已簽到 / 已签到」关键字 |

#### 2.5.5 评论与论坛

| 方法 | 路径 | 参数 | 说明 / 返回 |
| --- | --- | --- | --- |
| POST | `/comment` | `comment`、`aid`、可选 `comment_id`（回复评论） | 发表本子评论 / 回复。`res_data` 含 `cid`、`msg`；不重试 |
| POST | `/comment_delete` | `comment_id`、可选 `aid` | 删除评论（仅移动端，不重试） |
| GET | `/forum` | `mode=all`、`page`、可选 `aid` | 全站评论（不带 `aid`）或本子评论（带 `aid`）。`model_data` 含 `{list, total}`，每条评论字段见 2.6.6 |

### 2.6 App API 响应数据结构

#### 2.6.1 `/album` 详情字段（示例）

```json
{
  "id": 123,
  "name": "[狗野叉漢化]",
  "author": ["AREA188"],
  "images": ["00004.webp"],
  "description": null,
  "total_views": "41314",
  "likes": "918",
  "series": [{"id": "350235", "name": "第2話 下", "sort": "2"}],
  "series_id": "0",
  "comment_total": "5",
  "tags": ["全彩", "中文"],
  "works": [],
  "actors": [],
  "related_list": [{"id": "333718", "author": "been", "description": "", "name": "...", "image": ""}],
  "liked": false,
  "is_favorite": false,
  "total_photos": 50,
  "addtime": 1655251200
}
```

适配到实体字段：

| 实体字段 | 来源字段 | 说明 |
| --- | --- | --- |
| `album_id` | `id` | |
| `name` | `name` | |
| `authors` | `author` | 列表 |
| `tags` / `works` / `actors` | 同名字段 | 列表 |
| `views` | `total_views` | |
| `likes` | `likes` | |
| `comment_count` | `comment_total` | |
| `description` / `is_favorite` / `liked` / `series_id` / `related_list` | 同名字段 | |
| `page_count` | `total_photos` | |
| `pub_date` | `addtime` | Unix 秒转 `YYYY-MM-DD` |
| `episode_list` | `series` | 元素 `(id, sort, name)`，按 `sort` 去重排序 |
| `scramble_id` / `update_date` | 固定 `'0'` | App 详情不返回，需要时再查 `/chapter_view_template` |

#### 2.6.2 `/chapter` 详情字段（示例）

```json
{
  "id": 413446,
  "series": [{"id": "487043", "name": "第48話", "sort": "48"}],
  "tags": "慾望 調教 NTL 地鐵 戲劇",
  "name": "癡漢成癮-第2話",
  "images": ["00047.webp"],
  "series_id": "400222",
  "is_favorite": false,
  "liked": false
}
```

| 实体字段 | 来源字段 | 说明 |
| --- | --- | --- |
| `photo_id` | `id` | |
| `name` / `series_id` | 同名字段 | |
| `page_arr` | `images` | 图片文件名数组 |
| `_tags` | `tags` | App 端为空格分隔字符串，`tags` 属性按空格切分（单本/有 `from_album` 时取本子标签） |
| `sort` | `series` 中 `id` 匹配项的 `sort`，默认 1 | |
| `scramble_id` | `/chapter_view_template` | |
| `data_original_domain` | 图片域名列表随机一项 | |

- `album_id`：`series_id == 0`（单本）时为 `photo_id`，否则为 `series_id`。
- `index` / `album_index`：单本且 `sort == 2` 时归一化为 1。

#### 2.6.3 列表项 `albumItem` 结构（搜索 / 分类 / 收藏 / 最新 / 推荐 / 追更 / 观看历史）

```json
{
  "id": "441923",
  "author": "MANA",
  "description": "",
  "name": "[MANA] 神里绫华5",
  "image": "",
  "latest_ep": null,
  "latest_ep_aid": null,
  "category": {"id": "1", "title": "同人"},
  "category_sub": {"id": "1", "title": "同人"}
}
```

分页对象统一为 `(album_id, item_dict)` 元组列表，`total` 为总条数，页大小常量：搜索 80、收藏 20、观看历史 20、追更 20、每周必看 20、连载更新 40、评论 10。

#### 2.6.4 `/favorite` 返回结构

```json
{
  "list": [ /* albumItem */ ],
  "folder_list": [
    {"0": "123", "FID": "123", "1": "456", "UID": "456", "2": "收藏夹名", "name": "收藏夹名"}
  ],
  "total": "87",
  "count": 20
}
```

#### 2.6.5 用户资料（`/useredit/{uid}`）

直接返回用户资料字典（键值来自服务端），解析时过滤 `password`、`password_confirm`。

#### 2.6.6 评论条目字段

| 字段 | 说明 |
| --- | --- |
| `CID` | 评论 ID |
| `AID` | 关联本子 ID |
| `UID` | 用户 ID |
| `parent_CID` | 父评论 ID，`0` 归一化为 `None` |
| `content` | 评论内容（HTML 会被剥成纯文本） |
| `username` / `nickname` | 用户名 / 昵称 |
| `is_spoiler` / `spoiler` | 是否剧透（`spoiler == '2'` 或真值） |
| `addtime` | 发布时间 |
| `likes` | 点赞数（可为空） |
| `replys` | 回复评论数组，递归同结构 |

#### 2.6.7 登录响应 `res_data` 示例

```json
{
  "uid": "123",
  "username": "x",
  "email": "x",
  "emailverified": "yes",
  "photo": "x",
  "fname": "",
  "gender": "x",
  "message": "Welcome x!",
  "coin": 123,
  "album_favorites": 123,
  "s": "x",
  "level_name": "x",
  "level": 1,
  "nextLevelExp": 123,
  "exp": "123",
  "expPercent": 123,
  "badges": [],
  "album_favorites_max": 123
}
```

登录成功后客户端还会从 `res_data.s` 读取 `AVS` 写入 cookies，并保存 `jwttoken`。

---

## 3. 网页端接口（`impl: html`）

### 3.1 域名与请求头

- 永久跳转地址：`https://jm365.work/3YeBdF`，跟随 301/302 得到当前可用网页域名（`get_html_url`）。
- 发布页：`https://jmcomicgo.org`，解析含 `jm`/`comic` 关键字的域名列表（`get_html_domain_all`）。
- 默认 headers（`HTML_HEADERS_TEMPLATE`）：Chrome UA、`accept-language: zh-CN,zh;q=0.9`、`referer: https://18comic.vip/` 等；按目标域名覆盖 `authority`、`origin`、`referer`。
- 鉴权：登录后保存响应 cookies（核心为 `AVS`）；受保护页面若被 302 到 `/login` 判定为登录失效。
- 特殊错误：HTTP 403（IP 地区禁止/反爬）、500、520、524 直接抛出；响应体短文本含 `Could not connect to mysql!`、`Restricted Access!` 也会抛错；重定向到 `/error/album_missing`、`/error/user_missing`、`/error/invalid_module` 分别抛对应异常。
- 请求入口 `get_jm_html`：非 200 先检查特殊状态码再抛错。

### 3.2 页面路由

| 方法 | 路径 | 参数 | 说明 |
| --- | --- | --- | --- |
| GET | `/album/{id}` | 路径参数本子 ID | 本子详情 HTML（解析见 3.4） |
| GET | `/photo/{id}` | 路径参数章节 ID | 章节详情 HTML（解析见 3.4） |
| GET | `/search/photos` | `main_tag`、`search_query`、`page`、`o`、`t`；传 `year` 时追加 `t=c`、`y={year}`、`mo={month 或 0}` | 全站搜索；支持重定向到 `/album/{id}`（搜索车号时） |
| GET | `/search/photos/{category}` 或 `/search/photos/{category}/sub/{sub_category}` | 同上 | 带分类搜索；`category=0` 时用 `/search/photos` |
| GET | `/albums`、`/albums/{category}`、`/albums/{category}/sub/{sub_category}` | `page`、`o`、`t` | 分类 / 排行列表 |
| GET | `/serialization/{date}` | 路径参数 `date`（默认 `0`） | 连载更新（仅第 1 页有效，`page > 1` 返回空页）；`ser_type` 用于前端过滤 |
| GET | `/week` 或 `/week/{category_id}` | 可选 `type`（`manga`/`another`） | 每周必看（单页，`page > 1` 返回空页） |
| GET | `/` | 无 | 首页，用于提取 `data-dailyid="(\d+)"` 获取签到活动 ID |
| POST | `/login` | `username`、`password`、`id_remember=on`、`login_remember=on`、`submit_login=''` | 登录（不跟随重定向）；要求响应 JSON `status == 1` 且 Set-Cookie 含 `AVS` |
| GET | `/user/{username}/favorite/albums` | `page`、`o`、`folder` | 收藏夹页面（HTML） |
| POST | `/user/{username}/favorite/albums` | 见下表 | 收藏夹管理（HTML 响应，解析 `toastr['success'/'error']` 提示） |
| GET | `/user/{username}/favorite/watchlist` | `page`（仅 page > 1 时附加） | 观看历史页面（HTML，`#watch_form`） |
| GET | `/user/{username}/tracking` | `page`（仅 page > 1 时附加） | 追更列表页面（HTML，`#watch_form`） |
| GET | `/user/{username}` | 无 | 个人主页（HTML，解析用户资料） |

网页端收藏夹 POST 表单字段：

| 操作 | 字段 |
| --- | --- |
| 新建收藏夹 | `addfolder-name={folder_name}` |
| 重命名收藏夹 | `editfolder-fid={folder_id}`、`editfolder-name={folder_name}` |
| 删除空收藏夹 | `deletefolder-name={folder_id}` |
| 移动本子到收藏夹 | `movefolder-fid={folder_id}`、`movefolder-aid={album_id}` |

### 3.3 AJAX 接口

| 方法 | 路径 | 参数 | 说明 / 返回 |
| --- | --- | --- | --- |
| POST | `/ajax/favorite_album` | `album_id`、`fid` | 收藏本子。返回 `{status: 1, msg}`；`status != 1` 抛错（提示含未登录关键字时判定登录失效） |
| POST | `/ajax/delete_favorite_album` | `album_id` | 取消收藏。返回 `{status: 1, msg}` |
| POST | `/ajax/vote_album` | `album_id`、`vote=likes` | 点赞本子。返回 `{status, msg}`；`status == 0` 或 `err == true` 抛错 |
| POST | `/ajax/remove_album_playlist` | `video_id`、`list=watchlist` | 移除观看历史。要求 `status == 1` |
| POST | `/ajax/album_comment` | `video_id`、`comment`、`originator=''`、`status='true'`；回复时改为 `comment_id`、`is_reply=1`、`forum_subject=1`（去掉 `status`） | 发表 / 回复评论。要求 `err is False`，返回 `{cid, msg}` |
| POST | `/ajax/album_pagination` | `video_id`、`page`、`series=1`、`with_ad_wcm=1` | 本子评论分页。返回 `{code: HTML 片段, message?}`，HTML 片段解析为评论列表 |
| POST | `/ajax/forum_more` | `page`、`with_ad_wcm=1` | 全站评论分页。返回结构同上 |
| GET | `/ajax/user_daily_event` | `daily_id` | 每日签到信息与打卡记录（JSON） |
| POST | `/ajax/user_daily_sign` | `daily_id`、`oldStep`（默认 `1`） | 每日签到。成功 `status == 1`；重复签到 `error == 'finished'` 或 `status == 0` 且 `msg` 含已签到关键字；不重试 |

AJAX 错误消息可能为 Bootstrap alert HTML（Unicode 转义），解析时取 `</button>(.*?)</div>` 内文本。

### 3.4 HTML 页面字段提取

#### 本子页 `/album/{id}`（`analyse_jm_album_html`，先尝试 base64 解码 `const html = base64DecodeUtf8("...")`）

| 字段 | 正则 / 位置 |
| --- | --- |
| `album_id` | `<span class="number">.*?：JM(\d+)</span>` |
| `scramble_id` | `var scramble_id = (\d+);` |
| `name` | `id="book-name"[^>]*?>([\s\S]*?)<` |
| `description` | `[叙\|敘]述：([\s\S]*?)</h2>` |
| `episode_list` | `data-album="(\d+)"...第(\d+)[话話]([\s\S]*?)<...>`，元素 `(photo_id, sort, name)` |
| `page_count` | `<span class="pagecount">.*?:(\d+)</span>` |
| `pub_date` / `update_date` | `>上架日期 : (.*?)</span>` / `>更新日期 : (.*?)</span>` |
| `works` / `actors` / `tags` / `authors` | `<span itemprop="author" data-type="works|actor|tags|author">` 内 `<a>` 文本 |
| `likes` | `<span id="albim_likes_\d+">(.*?)</span>` |
| `views` | `<span>(.*?)</span>\n *<span>(次觀看|观看次数|次观看次数)</span>` |
| `comment_count` | `<div class="badge"... id="total_video_comments">(\d+)</div>` |
| `is_favorite` | 收藏按钮带 `btn-primary` 类 |
| `liked` | `love_likes_{id}` 按钮内含 `style="color:red"` |
| `related_list` | `id="related_comics"` 区块片段二次解析 |

#### 章节页 `/photo/{id}`（`analyse_jm_photo_html`）

| 字段 | 正则 |
| --- | --- |
| `photo_id` | `<meta property="og:url" content=".*?/photo/(\d+)/?.*?">` |
| `scramble_id` | `var scramble_id = (\d+);` |
| `name` | `<title>([\s\S]*?)\|.*</title>` |
| `_tags` | `<meta name="keywords"[\s\S]*?content="(.*?)"` |
| `series_id` | `var series_id = (\d+);` |
| `sort` | `var sort = (\d+);` |
| `page_arr` | `var page_arr = (.*?);`（JSON 数组） |
| `data_original_domain` | `src="https://(.*?)/media/albums/blank` |
| `data_original_0` | `data-original="(.*?)"[^>]*?id="album_photo[^>]*?data-page="0"`（其中 `?` 后的查询参数会被保留，如 `v=时间戳`） |

#### 列表页

- 搜索 / 分类页：解析卡片链接 `/album/(\d+)`、标题、标签、封面（含 `_3x4` 尺寸封面）及总数（`共 N 个` / `class="text-white">N+</span> A漫`）；存在 `ul.pagination` 时以「是否存在下一页链接」计算页数。
- 收藏夹 / 观看历史 / 追更列表：解析 `#watch_form` 下 `div.list-col` 卡片；收藏夹额外解析 `folder_list` 与 `总数: X / Y`。
- 每周必看：解析分类期数列表、类型分栏、本子卡片（id、标题、作者、标签）。
- 连载更新：解析页面本子卡片并按 `ser_type` 过滤。
- 热门标签：解析标签链接列表。
- 用户主页：解析 `header-username` / `header-right-username`、`header-personal-avatar`、`user-current-title`、`header-profile-exp`、`header-profile-rows` 行键值，返回 `{username, avatar, title, exp, rows}`，过滤 `password`、`password_confirm`。

---

## 4. 图片资源与图片还原

### 4.1 封面与图片 URL

- 封面：`https://{image_domain}/media/albums/{album_id}{size}.jpg`，`size` 可空或 `_3x4` 等。
- 章节图片（App）：`https://{image_domain}/media/photos/{photo_id}/{image_name}`，`image_name` 来自 `/chapter` 的 `images` 数组（如 `00001.webp`）。
- 网页端模板：`https://cdn-msp.{domain}/media/photos/{photo_id}/{index:05}{suffix}`，`index` 从 1 开始，后缀候选 `.jpg`、`.webp`、`.png`、`.gif`。
- 网页端图片 URL 需保留 `data-original` 中的查询参数（常见为 `?v={更新时间戳}`），否则可能返回空数据。
- 图床链接识别：仅处理路径以 `/media/` 开头的链接；请求失败时按域名列表顺序切换候选图床（`parse_jm_media_url`）。

### 4.2 图片分割（scramble）算法

设 `scramble_id` 来自章节页 `var scramble_id` 或 `/chapter_view_template`，`aid` 为图片所属 `photo_id`，`filename` 为图片文件名（含后缀，如 `00001.webp`）：

```python
def get_num(scramble_id, aid, filename):
    scramble_id = int(scramble_id); aid = int(aid)
    if aid < scramble_id:
        return 0
    if aid < 268850:
        return 10
    x = 10 if aid < 421926 else 8
    md5hex = md5(f"{aid}{filename}".encode()).hexdigest()
    return (ord(md5hex[-1]) % x) * 2 + 2
```

- 常量：`SCRAMBLE_220980 = 220980`（获取失败回退值）、`SCRAMBLE_268850 = 268850`、`SCRAMBLE_421926 = 421926`。
- `.gif` 动图无需解密（`num = 0`）。
- 还原算法（`decode_image`）：将原图按水平条带切分为 `num` 份后逆序重排。具体：`h = 原图高`，`over = h % num`，第 `i`（0..num-1）条源区域起点 `y_src = h - floor(h/num)*(i+1) - over`，高度 `move = floor(h/num)`（`i==0` 时再加 `over`），目标起点 `y_dst = floor(h/num)*i`（`i>0` 时再加 `over`）。

---

## 5. 枚举常量

### 5.1 排序 `order_by`（`o`）

| 值 | 含义 |
| --- | --- |
| `mr` | 最新 |
| `old` | 最旧（仅移动端 API 搜索生效） |
| `mv` | 观看数 |
| `mp` | 图片数 |
| `tf` | 喜欢数 |
| `tr` | 评分（主要网页端） |
| `md` | 评论数（主要网页端） |

收藏夹排序：`mr` 收藏时间、`mp` 更新时间。排行组合：`mv_m` 月榜、`mv_w` 周榜、`mv_t` 日榜。

### 5.2 时间段 `time`（`t`）

| 值 | 含义 |
| --- | --- |
| `t` | 今天 |
| `w` | 本周 |
| `m` | 本月 |
| `a` | 全部 |

### 5.3 主分类 `category`（`c`）

| 值 | 含义 |
| --- | --- |
| `0` | 全部 |
| `doujin` | 同人 |
| `single` | 单本 |
| `short` | 短篇 |
| `another` | 其他 |
| `hanman` | 韩漫 |
| `meiman` | 美漫 / 英文站 |
| `another_cosplay` | cosplay（移动端现行；网页端用 `another` + 副分类 `cosplay`） |
| `doujin_cosplay` | 历史 slug，已回退为 `doujin` |
| `3D` | 3D |
| `english_site` | 历史 slug，已回退为全部 |

### 5.4 副分类 `sub_category`

| 值 | 含义 | 适用范围 |
| --- | --- | --- |
| `chinese` | 汉化 | 通用 |
| `japanese` | 日语 | 通用 |
| `no_mosaic` | 禁漫去码 | 通用（App 2.1.15 可能返回主分类结果） |
| `coloring` | 禁漫上色 | 通用 |
| `other` / `3d` / `cosplay` | 其他漫画 / 3D / cosplay | `another` |
| `CG` | CG | `doujin` |
| `youth` | 青年漫 | `single` |
| `18scan` / `manhwa` / `comic` / `other` | 美漫子类 | `meiman` |
| `irodori` / `fakku` | 仅移动端生效 | `meiman` |

### 5.5 其他

- 连载更新 `ser_type`：`all`、`manga`、`hanman`；`date=0` 表示已完结。
- 每周必看 `week_type`：`manga`（日漫）、`another`（其他）。
- 搜索 `main_tag`：`0` 站内、`1` 作品、`2` 作者、`3` 标签、`4` 角色。
- 页大小：搜索 80、收藏 20、观看历史 20、追更 20、每周必看 20、连载更新 40、评论 10。

---

## 6. 错误处理摘要

| 场景 | 行为 |
| --- | --- |
| App API HTTP 5xx | 按状态码映射提示后抛错并重试 |
| App API 非 JSON 响应 | 除 `/chapter_view_template` 外抛错重试 |
| App API 外层 `code != 200` | 抛响应异常；401 结合 `data` 判定会话失效 |
| App API `/chapter` 返回 `images` 为空 | 触发切换域名重试 |
| App API 登录失败 | `s`（AVS）缺失抛错；HTTP 401 + `data == []` 但 `errorMsg` 非 `Authentication fail.` 时不误判为会话失效 |
| Web 端 HTTP 403/500/520/524 | 直接抛错（IP 限制 / 服务器异常 / 超时） |
| Web 端 302 到 `/login` | 抛 `AuthExpiredException` |
| Web 端 `/error/album_missing` | 抛 `MissingAlbumPhotoException` |
| Web 端 `/error/user_missing` | 抛响应异常（用户不存在或未登录） |
| Web 端翻页越界 | 请求路径变化且非 Cloudflare 质询页时返回空页 |
| 写接口 | 点赞 / 收藏 / 评论 / 签到 / 建夹 / 删评等 `retry_times=0` |

---

## 7. Python 方法 ↔ 接口映射

| 客户端方法 | App API（`api`） | 网页端（`html`） |
| --- | --- | --- |
| `get_album_detail(album_id)` | `GET /album?id=` | `GET /album/{id}` |
| `get_photo_detail(photo_id)` | `GET /chapter?id=` + `/chapter_view_template` + `/album` | `GET /photo/{id}` + `/album/{id}` |
| `search(...)` / `search_site/work/author/tag/actor` | `GET /search` | `GET /search/photos[/{cat}[/sub/{sub}]]` |
| `categories_filter` / `month/week/day_ranking` | `GET /categories/filter` | `GET /albums[/{cat}[/sub/{sub}]]` |
| `latest` | `GET /latest?page={page-1}` | 分类接口（`c=0,o=mr,t=a`） |
| `hot_tags` | `GET /hot_tags` | `GET /albums`（解析标签） |
| `get_categories` | `GET /categories` | 不支持（抛 `NotImplementedError`） |
| `serialization` | `GET /serialization` | `GET /serialization/{date}` |
| `get_week` / `week_filter` | `GET /week` / `GET /week/filter` | `GET /week[/{cid}]?type=` |
| `random_recommend` | `GET /random_recommend` | 不支持 |
| `login` | `POST /login` | `POST /login` |
| `like_album` | `POST /like` | `POST /ajax/vote_album` |
| `watch_list` / `delete_watch_list` | `GET /watch_list` / `POST /watch_list` | `GET /user/{u}/favorite/watchlist` / `POST /ajax/remove_album_playlist` |
| `album_tracking` / `is_album_tracked` / `toggle_album_tracking` | `POST /album_tracking` / `GET|POST /album_sertracking` | `GET /user/{u}/tracking` / 不支持 |
| `get_user_profile` | `GET /useredit/{uid}` | `GET /user/{username}` |
| `album_comment` | `POST /comment` | `POST /ajax/album_comment` |
| `delete_comment` | `POST /comment_delete` | 不支持 |
| `album_pagination` / `forum_pagination` | `GET /forum`（带/不带 `aid`） | `POST /ajax/album_pagination` / `POST /ajax/forum_more` |
| `favorite_folder` | `GET /favorite` | `GET /user/{u}/favorite/albums` |
| `add_favorite_album` / `delete_favorite_album` | `POST /favorite`（Toggle + 校验 / 回滚） | `POST /ajax/favorite_album` / `POST /ajax/delete_favorite_album` |
| `create/rename/delete_favorite_folder`、`move_favorite_album` | `POST /favorite_folder`（`type=add/edit/del/move`） | `POST /user/{u}/favorite/albums`（对应表单字段） |
| `get_favorite_tags` / `update_favorite_tags` | `GET /tags_favorite` / `POST /tags_favorite_update` | 不支持 |
| `get_daily` / `daily_checkin` | `GET /daily` / `POST /daily_chk` | `GET /ajax/user_daily_event` / `POST /ajax/user_daily_sign` |
| `setting`（App 客户端） | `GET /setting` | — |

---

## 8. 源码位置索引

| 内容 | 文件 |
| --- | --- |
| App 接口常量、实现、校验 | `src/jmcomic/jm_client_impl.py`（`JmApiClient`，约 1139–2131 行） |
| Web 接口实现 | `src/jmcomic/jm_client_impl.py`（`JmHtmlClient`，约 321–1136 行） |
| 异步客户端 | `src/jmcomic/jm_async_client.py`（`AsyncJmApiClient` / `AsyncJmHtmlClient`） |
| 常量、域名、headers | `src/jmcomic/jm_config.py`（`JmMagicConstants`、`JmModuleConfig`） |
| 加解密、分页解析、实体适配、图片还原 | `src/jmcomic/jm_toolkit.py`（`JmCryptoTool`、`JmPageTool`、`JmApiAdaptTool`、`JmImageTool`） |
| 响应包装、登录态判定 | `src/jmcomic/jm_client_interface.py`（`JmApiResp`、`JmResp` 等） |
| 实体定义 | `src/jmcomic/jm_entity.py` |
| 公共方法接口 | `src/jmcomic/jm_client_interface.py`（`JmcomicClient` 及各 Mixin） |
