import {cookies} from "next/headers";
import "./privacy.css";
export const metadata = {title: "数据与隐私 · Pi Research"};
const sections = [
  ["空间与设备", "Spaces and devices", "研究空间、文献记录、已保存的笔记和路线保存在站点云端。正式空间按所有者访问。浏览器保存访问身份、偏好及部分未提交的草稿。仅通过浏览器访问时，清除站点数据会影响找回资料。请在原浏览器连接 ChatGPT，以便跨设备恢复。", "Spaces, paper records, saved notes and routes are stored on the site server and scoped to their owner. Browser storage holds access information, preferences and some unsaved drafts. Connect ChatGPT in the original browser before clearing site data to enable recovery on another device."],
  ["账号与模型", "Accounts and model access", "演示空间提供预设资料。游客可以阅读和保存资料，验证个人密钥后可手动扫描论文。连接 ChatGPT 账号后，可使用站点提供的 DeepSeek 额度，也可以开启后台搜索。新空间默认关闭自动搜索。", "The demo uses curated material. Guests can read and save papers, and scan manually after verifying a personal key. Connect your ChatGPT account to use the site’s DeepSeek allowance or enable background searches. Automatic search is off in new spaces."],
  ["使用哪个密钥", "Which key is used", "手动请求优先使用这个浏览器里已验证的个人密钥。未配置个人密钥时，已连接账号的工作区可以使用站点额度。后台搜索使用站点密钥。", "Manual requests use a verified personal key in this browser first. Without one, a connected workspace can use the site’s allowance. Background searches use the site key."],
  ["每日用量", "Daily usage", "每个空间的文献扫描每天最多分析 64 次，每个工作区的所有空间合计 120 次，全站合计 600 次。一次扫描可能用到多次分析，剩余额度见扫描页。问答单独计数，每个工作区每天最多 50 次，全站合计 200 次。", "Literature scans allow up to 64 analyses per space per day, 120 per workspace and 600 sitewide. One scan can use several analyses. See Discovery for remaining capacity. Q&A is counted separately, up to 50 requests per workspace per day and 200 sitewide."],
  ["发送哪些内容", "What leaves the site", "文献检索会向学术来源发送检索词。使用 AI 推荐、对话或整理笔记时，相关研究方向、论文内容、问题或选中的笔记会提交给所选模型服务商。百炼个人密钥使用阿里云百炼北京地域的 DeepSeek 模型，直连密钥使用 DeepSeek 官方服务。普通保存笔记和已有资料阅读可独立使用。", "Search terms go to scholarly sources. AI recommendations, chats and note synthesis send relevant research preferences, paper content, questions or selected notes to the selected provider. Direct connections use DeepSeek. A Bailian key connects to DeepSeek through Alibaba Cloud Model Studio in Beijing. You can save notes and read existing material independently."],
  ["从我的 PDF 取图", "Figures from my PDF", "此功能在浏览器中读取文件，不上传 PDF 或取出的图片。浏览器可保存裁图、图注、页码和文献标识，供本机回看。可以在论文页选择“移除本机存图”。退出时会清理本机存图。", "The browser extracts the figure locally. The PDF and its crop stay on this device. This browser can save the crop, caption, page and paper details for later. Use Remove local figure in the reader or sign out to clear it."],
  ["分享与撤回", "Shared links", "快照只公开预览中的资料，持有链接的人可阅读和转发。在“访问与恢复”可管理已分享的链接。撤回或过期会阻止后续访问，接收者已经下载或复制的内容仍可能保留。", "Anyone with a snapshot link can read and forward its previewed content. Manage links in Access & recovery. Revocation or expiry stops future access; recipients may retain downloaded copies."],
  ["导出、保留与清除", "Export and retention", "在论文库的“导出资料”可下载全库文献与笔记 JSON，或下载 BibTeX、RIS 书目。导出文件不包括完整账户和研究路线。已保存资料持续保留；移入“已删除”后可恢复。要清除，请在该列表选“永久清除”并输入空间名称。此操作针对站点活动数据库；托管方备份的保留周期未获确认。", "From the library, export all papers and notes as JSON or bibliographic records as BibTeX or RIS. These exports exclude full account and route data. Saved data is retained until removal. Deleted spaces remain recoverable until you choose permanent removal and confirm the space name. This removes data from the active database; the hosting provider’s backup retention period is unconfirmed."],
];
export default async function Privacy({searchParams}:{searchParams:Promise<{lang?:string}>}) {
  const en=(await searchParams).lang==="en";
  const exited=(await cookies()).get("pi_workspace_signed_out")?.value==="1";
  return <main className="pi-privacy" lang={en?"en":"zh-CN"}>
    <nav><a href={exited?(en?"/signed-out?lang=en":"/signed-out"):"/"}>{en?"Back to Pi Research":"返回 Pi Research"}</a><a lang={en?"zh-CN":"en"} href={en?"/privacy":"/privacy?lang=en"}>{en?"中文":"English"}</a></nav>
    <h1>{en?"Data & privacy":"数据与隐私"}</h1>
    {sections.map(([zhTitle,enTitle,zhCopy,enCopy])=><section key={enTitle}><h2>{en?enTitle:zhTitle}</h2><p>{en?enCopy:zhCopy}</p></section>)}
    <h2>{en?"Support and data requests":"联系与数据请求"}</h2><p>{en?"For recovery, privacy or deletion assistance, email ":"找回资料、隐私咨询或清除请求，请联系 "}<a href="mailto:627875273@qq.com">627875273@qq.com</a>{en?".":"。"}</p>
  </main>;
}
