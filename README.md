# Desktop Pet

**[在线试玩](https://jiangshr-mjl.github.io/pets/)**　电脑和手机都能玩，无需登录或安装。

<p align="center">
  <a href="https://jiangshr-mjl.github.io/pets/">
    <img src="./web/share.png" width="560" alt="点击试玩 Desktop Pet。Paddi 正在吃草莓雪糕，水豚噜噜端着奶茶坐在沙发上。">
  </a>
</p>

点一下桌宠左边的空地，Paddi 会团成毛球滚过来，水豚噜噜会骑着小摩托来找你。再点右边，看看噜噜换了什么交通工具。

## 选一只桌宠

点左上角的「全部桌宠」搜索名字，或用画面两侧的箭头切换。喜欢哪只，就点右上角的下载图标，也可以直接下载下面的 Codex V2 安装包。

| 桌宠 | 点一下 | 长按或悬停 | 下载 |
| --- | --- | --- | --- |
| [Paddi](./downloads/paddi/) | 挑眉吐舌，打盹时会惊醒 | 跳起来吃雪糕 | [ZIP · 2.48 MB](https://jiangshr-mjl.github.io/pets/downloads/Paddi-Codex-V2.zip) |
| [水豚噜噜（LuLu）](./downloads/lulu/) | 举杯向你打招呼 | 跳起来背过身 | [ZIP · 1.95 MB](https://jiangshr-mjl.github.io/pets/downloads/LuLu-Codex-V2.zip) |

## 在网页里怎么玩

- **拖动桌宠**，松手后它会留在新位置。轻点空地可以把它叫过来。
- **移动鼠标或在空地滑动手指**，看它朝你的方向转头。两只桌宠各有 16 个视线方向。
- **点底部动作栏**，任选 9 组动作中的一组。桌宠会在原地表演，结束后自动恢复。手机上可以左右滑动动作栏。
- **点右上角的暂停图标**，让它留在原地。此时仍能逗它、拖动它或点播动作。

网页先显示桌宠，再加载常用动作。点播的动作会优先加载，网络中断后会自动重试。浏览器允许时，网页会缓存无损图像并记住上次选择。

## 安装到 Codex

1. 在电脑上解压 ZIP，取出里面的 `paddi` 或 `lulu` 文件夹。
2. 将整个角色文件夹放到下表对应的目录中。如果设置过 `CODEX_HOME`，请用该目录下的 `pets` 文件夹。若 `pets` 文件夹还不存在，先创建它。
3. 打开「设置 → 宠物」，刷新列表，选中刚添加的角色。[查看官方桌宠说明](https://learn.chatgpt.com/docs/pets)

| 系统 | 放置角色文件夹的位置 |
| --- | --- |
| Windows | `%USERPROFILE%\.codex\pets` |
| macOS | `~/.codex/pets/` |

如果刷新后找不到角色，检查解压时是否多套了一层文件夹。以 Paddi 为例，`pets/paddi/` 下应直接有 [pet.json](./downloads/paddi/pet.json) 和 [spritesheet.png](./downloads/paddi/spritesheet.png)。
