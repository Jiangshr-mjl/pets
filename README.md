# Desktop Pet

**[在线试玩](https://jiangshr-mjl.github.io/pets/)**　电脑和手机都能玩，无需登录或安装。

<table align="center">
  <tr>
    <td align="center" width="219">
      <a href="https://jiangshr-mjl.github.io/pets/"><img src="./web/media/preview-paddi.webp" width="100%" alt="Paddi 跳起来吃草莓雪糕，落地后坐下摸肚子"></a><br>
      <strong>Paddi</strong><br>
      <a href="https://jiangshr-mjl.github.io/pets/downloads/Paddi-Codex-V2.zip" title="Paddi · Codex V2 · 2.48 MB">下载&nbsp;ZIP</a>
    </td>
    <td align="center" width="219">
      <a href="https://jiangshr-mjl.github.io/pets/"><img src="./web/media/preview-lulu.webp" width="100%" alt="水豚噜噜坐在沙发上喝奶茶，举杯向你打招呼"></a><br>
      <strong>水豚噜噜</strong><br>
      <a href="https://jiangshr-mjl.github.io/pets/downloads/LuLu-Codex-V2.zip" title="LuLu · Codex V2 · 1.95 MB">下载&nbsp;ZIP</a>
    </td>
  </tr>
</table>

点动图进入网页。长按 Paddi 或把鼠标停在它身上，它会跳起来吃雪糕。点一下噜噜，它会举起奶茶和你干杯。

## 在网页里怎么玩

- **切换桌宠**，点画面两侧的箭头，或在左上角的「全部桌宠」里搜索名字。点右上角的下载图标可保存当前桌宠的 Codex V2 安装包。
- **点一下桌宠左边的空地**，Paddi 会团成毛球滚过来，噜噜会骑着小摩托来找你。再点右边，看看噜噜换了什么交通工具。
- **点一下 Paddi**，它会挑眉吐舌，打盹时会惊醒。长按或悬停在噜噜身上，它会跳起来背过身。
- **拖动桌宠**，松手后它会留在新位置。
- **移动鼠标或在空地滑动手指**，看它朝你的方向转头。两只桌宠各有 16 个视线方向。
- **点底部动作栏**，任选 9 组动作中的一组。桌宠会在原地表演，结束后自动恢复。手机上可以左右滑动动作栏。
- **点右上角的暂停图标**，让它留在原地。此时仍能逗它、拖动它或点播动作。

网页先显示桌宠，再加载常用动作。点播的动作会优先加载，网络中断后会自动重试。浏览器允许时，网页会缓存无损图像并记住上次选择。

## 安装到 Codex

1. 在电脑上解压 ZIP，取出里面的 [`paddi`](./downloads/paddi/) 或 [`lulu`](./downloads/lulu/) 文件夹。
2. 将整个角色文件夹放到下表对应的目录中。如果设置过 `CODEX_HOME`，请用该目录下的 `pets` 文件夹。若 `pets` 文件夹还不存在，先创建它。
3. 打开「设置 → 宠物」，刷新列表，选中刚添加的角色。[查看官方桌宠说明](https://learn.chatgpt.com/docs/pets)

| 系统 | 放置角色文件夹的位置 |
| --- | --- |
| Windows | `%USERPROFILE%\.codex\pets` |
| macOS | `~/.codex/pets/` |

如果刷新后找不到角色，检查解压时是否多套了一层文件夹。以 Paddi 为例，`pets/paddi/` 下应直接有 [pet.json](./downloads/paddi/pet.json) 和 [spritesheet.png](./downloads/paddi/spritesheet.png)。
