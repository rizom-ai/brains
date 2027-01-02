# @brains/neovim-plugin

## 0.2.0-alpha.1360

No changes in this release.

## 0.2.0-alpha.1359

No changes in this release.

## 0.2.0-alpha.1358

No changes in this release.

## 0.2.0-alpha.1357

No changes in this release.

## 0.2.0-alpha.1356

No changes in this release.

## 0.2.0-alpha.1355

No changes in this release.

## 0.2.0-alpha.1354

No changes in this release.

## 0.2.0-alpha.1353

No changes in this release.

## 0.2.0-alpha.1352

No changes in this release.

## 0.2.0-alpha.1351

No changes in this release.

## 0.2.0-alpha.1350

No changes in this release.

## 0.2.0-alpha.1349

No changes in this release.

## 0.2.0-alpha.1348

No changes in this release.

## 0.2.0-alpha.1347

No changes in this release.

## 0.2.0-alpha.1346

No changes in this release.

## 0.2.0-alpha.1345

No changes in this release.

## 0.2.0-alpha.1344

No changes in this release.

## 0.2.0-alpha.1343

No changes in this release.

## 0.2.0-alpha.1342

No changes in this release.

## 0.2.0-alpha.1341

No changes in this release.

## 0.2.0-alpha.1340

No changes in this release.

## 0.2.0-alpha.1339

No changes in this release.

## 0.2.0-alpha.1338

No changes in this release.

## 0.2.0-alpha.1337

No changes in this release.

## 0.2.0-alpha.1336

No changes in this release.

## 0.2.0-alpha.1335

No changes in this release.

## 0.2.0-alpha.1334

No changes in this release.

## 0.2.0-alpha.1333

No changes in this release.

## 0.2.0-alpha.1332

No changes in this release.

## 0.2.0-alpha.1331

No changes in this release.

## 0.2.0-alpha.1330

No changes in this release.

## 0.2.0-alpha.1329

No changes in this release.

## 0.2.0-alpha.1328

No changes in this release.

## 0.2.0-alpha.1327

No changes in this release.

## 0.2.0-alpha.1326

No changes in this release.

## 0.2.0-alpha.1325

No changes in this release.

## 0.2.0-alpha.1324

No changes in this release.

## 0.2.0-alpha.1323

No changes in this release.

## 0.2.0-alpha.1322

No changes in this release.

## 0.2.0-alpha.1321

No changes in this release.

## 0.2.0-alpha.1320

No changes in this release.

## 0.2.0-alpha.1319

No changes in this release.

## 0.2.0-alpha.1318

No changes in this release.

## 0.2.0-alpha.1317

No changes in this release.

## 0.2.0-alpha.1316

No changes in this release.

## 0.2.0-alpha.1315

No changes in this release.

## 0.2.0-alpha.1314

No changes in this release.

## 0.2.0-alpha.1313

No changes in this release.

## 0.2.0-alpha.1312

No changes in this release.

## 0.2.0-alpha.1311

No changes in this release.

## 0.2.0-alpha.1310

No changes in this release.

## 0.2.0-alpha.1309

No changes in this release.

## 0.2.0-alpha.1308

No changes in this release.

## 0.2.0-alpha.1307

No changes in this release.

## 0.2.0-alpha.1306

No changes in this release.

## 0.2.0-alpha.1305

No changes in this release.

## 0.2.0-alpha.1304

No changes in this release.

## 0.2.0-alpha.1303

No changes in this release.

## 0.2.0-alpha.1302

No changes in this release.

## 0.2.0-alpha.1301

No changes in this release.

## 0.2.0-alpha.1300

No changes in this release.

## 0.2.0-alpha.1299

No changes in this release.

## 0.2.0-alpha.1298

No changes in this release.

## 0.2.0-alpha.1297

No changes in this release.

## 0.2.0-alpha.1296

No changes in this release.

## 0.2.0-alpha.1295

No changes in this release.

## 0.2.0-alpha.1294

No changes in this release.

## 0.2.0-alpha.1293

No changes in this release.

## 0.2.0-alpha.1292

No changes in this release.

## 0.2.0-alpha.1291

No changes in this release.

## 0.2.0-alpha.1290

### Patch Changes

- [#2115](https://github.com/rizom-ai/brains/pull/2115) [`a0f31c7`](https://github.com/rizom-ai/brains/commit/a0f31c7c02a099a1c7fa137c6c111a74a13d3067) Thanks [@yeehaa123](https://github.com/yeehaa123)! - What two people, or a person and the brain, do at the same moment no longer undoes one of the two.

  - **Drive:** a folder the brain cannot store fails only for the person who made it; before, everybody's next request failed too. A new empty PDF or image is accepted and takes its content when that arrives.
  - **Obsidian, Neovim and `brain vault`:** a note that was renamed and then edited stays one entry when the brain could not make the rename yet; before, the edit went up as a second entry. `brain vault` says it is retrying until everything was compared, also when a single file went up meanwhile.
  - **Comments:** a suggestion you accept stays when somebody dismisses it at that moment.
  - **Discussions:** one you dismiss stays dismissed when a refresh was running.
  - **Forms:** a form stays open when the brain is restarted during its daily check.
  - **Email replies:** a revision saved while the one before it is being sent stays a draft.
  - **Paperstage:** declining the newsletter wins over a sign-up on its way, two redraws of one piece at once count one drawing, and a failed drawing is given back without the page being open.
  - **Offboarding:** `brains-ops user:offboard` keeps an earlier final backup only when the server stayed off since. When it was started again, or Hetzner cannot tell, a new one is made before the server is deleted.
  - **Moving to a backup volume:** a move that was killed just before its cleanup no longer leaves deploys locked; the next run releases the lock.

## 0.2.0-alpha.1289

No changes in this release.

## 0.2.0-alpha.1288

No changes in this release.

## 0.2.0-alpha.1287

No changes in this release.

## 0.2.0-alpha.1286

No changes in this release.

## 0.2.0-alpha.1285

No changes in this release.

## 0.2.0-alpha.1284

No changes in this release.

## 0.2.0-alpha.1283

No changes in this release.

## 0.2.0-alpha.1282

No changes in this release.

## 0.2.0-alpha.1281

No changes in this release.

## 0.2.0-alpha.1280

No changes in this release.

## 0.2.0-alpha.1279

No changes in this release.

## 0.2.0-alpha.1278

No changes in this release.

## 0.2.0-alpha.1277

No changes in this release.

## 0.2.0-alpha.1276

No changes in this release.

## 0.2.0-alpha.1275

No changes in this release.

## 0.2.0-alpha.1274

No changes in this release.

## 0.2.0-alpha.1273

No changes in this release.

## 0.2.0-alpha.1272

No changes in this release.

## 0.2.0-alpha.1271

No changes in this release.

## 0.2.0-alpha.1270

No changes in this release.

## 0.2.0-alpha.1269

No changes in this release.

## 0.2.0-alpha.1268

No changes in this release.

## 0.2.0-alpha.1267

No changes in this release.

## 0.2.0-alpha.1266

No changes in this release.

## 0.2.0-alpha.1265

No changes in this release.

## 0.2.0-alpha.1264

No changes in this release.

## 0.2.0-alpha.1263

No changes in this release.

## 0.2.0-alpha.1262

No changes in this release.

## 0.2.0-alpha.1261

No changes in this release.

## 0.2.0-alpha.1260

No changes in this release.

## 0.2.0-alpha.1259

No changes in this release.

## 0.2.0-alpha.1258

No changes in this release.

## 0.2.0-alpha.1257

No changes in this release.

## 0.2.0-alpha.1256

No changes in this release.

## 0.2.0-alpha.1255

No changes in this release.

## 0.2.0-alpha.1254

No changes in this release.

## 0.2.0-alpha.1253

No changes in this release.

## 0.2.0-alpha.1252

No changes in this release.

## 0.2.0-alpha.1251

No changes in this release.

## 0.2.0-alpha.1250

No changes in this release.

## 0.2.0-alpha.1249

No changes in this release.

## 0.2.0-alpha.1248

No changes in this release.

## 0.2.0-alpha.1247

No changes in this release.

## 0.2.0-alpha.1246

No changes in this release.

## 0.2.0-alpha.1245

No changes in this release.

## 0.2.0-alpha.1244

No changes in this release.

## 0.2.0-alpha.1243

No changes in this release.

## 0.2.0-alpha.1242

No changes in this release.

## 0.2.0-alpha.1241

No changes in this release.

## 0.2.0-alpha.1240

No changes in this release.

## 0.2.0-alpha.1239

No changes in this release.

## 0.2.0-alpha.1238

No changes in this release.

## 0.2.0-alpha.1237

No changes in this release.

## 0.2.0-alpha.1236

No changes in this release.

## 0.2.0-alpha.1235

No changes in this release.

## 0.2.0-alpha.1234

No changes in this release.

## 0.2.0-alpha.1233

No changes in this release.

## 0.2.0-alpha.1232

No changes in this release.

## 0.2.0-alpha.1231

No changes in this release.

## 0.2.0-alpha.1230

No changes in this release.

## 0.2.0-alpha.1229

No changes in this release.

## 0.2.0-alpha.1228

No changes in this release.

## 0.2.0-alpha.1227

No changes in this release.

## 0.2.0-alpha.1226

No changes in this release.

## 0.2.0-alpha.1225

No changes in this release.

## 0.2.0-alpha.1224

No changes in this release.

## 0.2.0-alpha.1223

No changes in this release.

## 0.2.0-alpha.1222

No changes in this release.

## 0.2.0-alpha.1221

### Patch Changes

- [#1958](https://github.com/rizom-ai/brains/pull/1958) [`c98ff6d`](https://github.com/rizom-ai/brains/commit/c98ff6da9144e9555984483143e7a1366545adc9) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Comments the brain suggests from conversations show in the Obsidian plugin and in Neovim, as they do in Studio. In Obsidian, the Comments panel lists them under **Suggested from conversations**, above the threads, with where each was said; **Add to comments** makes one a thread and **Dismiss** removes it. In Neovim, `:Brain comments` lists them above the threads; `+` adds one to the comments and `-` dismisses it. A suggestion's passage is highlighted in the note once you go to it.

## 0.2.0-alpha.1220

No changes in this release.

## 0.2.0-alpha.1219

No changes in this release.

## 0.2.0-alpha.1218

No changes in this release.

## 0.2.0-alpha.1217

No changes in this release.

## 0.2.0-alpha.1216

No changes in this release.

## 0.2.0-alpha.1215

No changes in this release.

## 0.2.0-alpha.1214

No changes in this release.

## 0.2.0-alpha.1213

No changes in this release.

## 0.2.0-alpha.1212

No changes in this release.

## 0.2.0-alpha.1211

No changes in this release.

## 0.2.0-alpha.1210

No changes in this release.

## 0.2.0-alpha.1209

No changes in this release.

## 0.2.0-alpha.1208

No changes in this release.

## 0.2.0-alpha.1207

No changes in this release.

## 0.2.0-alpha.1206

No changes in this release.

## 0.2.0-alpha.1205

No changes in this release.

## 0.2.0-alpha.1204

No changes in this release.

## 0.2.0-alpha.1203

No changes in this release.

## 0.2.0-alpha.1202

### Patch Changes

- [#1934](https://github.com/rizom-ai/brains/pull/1934) [`2e9beb4`](https://github.com/rizom-ai/brains/commit/2e9beb4fb7dbbf7f019cafe9ae2f44ed944e4d87) Thanks [@yeehaa123](https://github.com/yeehaa123)! - People can comment on a passage of an entry. Select words in Studio and choose Comment: the thread appears beside the entry, with replies, resolving and reopening, and shows for everyone as it is written. A thread stays with its words while the entry is edited and says so when they are gone, so it can be attached to other words. Whoever can read an entry can comment on it, also from the page as it reads; comments are never public. The same threads show in the Obsidian plugin (a Comments panel and marked passages) and in Neovim (`:Brain comments`, `:'<,'>Brain comment`).

## 0.2.0-alpha.1201

No changes in this release.

## 0.2.0-alpha.1200

No changes in this release.

## 0.2.0-alpha.1199

No changes in this release.

## 0.2.0-alpha.1198

No changes in this release.

## 0.2.0-alpha.1197

No changes in this release.

## 0.2.0-alpha.1196

No changes in this release.

## 0.2.0-alpha.1195

No changes in this release.

## 0.2.0-alpha.1194

No changes in this release.

## 0.2.0-alpha.1193

No changes in this release.

## 0.2.0-alpha.1192

No changes in this release.

## 0.2.0-alpha.1191

No changes in this release.

## 0.2.0-alpha.1190

No changes in this release.

## 0.2.0-alpha.1189

No changes in this release.

## 0.2.0-alpha.1188

No changes in this release.

## 0.2.0-alpha.1187

No changes in this release.

## 0.2.0-alpha.1186

No changes in this release.

## 0.2.0-alpha.1185

No changes in this release.

## 0.2.0-alpha.1184

No changes in this release.

## 0.2.0-alpha.1183

No changes in this release.

## 0.2.0-alpha.1182

No changes in this release.

## 0.2.0-alpha.1181

No changes in this release.

## 0.2.0-alpha.1180

No changes in this release.

## 0.2.0-alpha.1179

No changes in this release.

## 0.2.0-alpha.1178

No changes in this release.

## 0.2.0-alpha.1177

No changes in this release.

## 0.2.0-alpha.1176

No changes in this release.

## 0.2.0-alpha.1175

No changes in this release.

## 0.2.0-alpha.1174

No changes in this release.

## 0.2.0-alpha.1173

No changes in this release.

## 0.2.0-alpha.1172

No changes in this release.

## 0.2.0-alpha.1171

No changes in this release.

## 0.2.0-alpha.1170

No changes in this release.

## 0.2.0-alpha.1169

No changes in this release.

## 0.2.0-alpha.1168

No changes in this release.

## 0.2.0-alpha.1167

No changes in this release.

## 0.2.0-alpha.1166

No changes in this release.

## 0.2.0-alpha.1165

No changes in this release.

## 0.2.0-alpha.1164

No changes in this release.

## 0.2.0-alpha.1163

No changes in this release.

## 0.2.0-alpha.1162

No changes in this release.

## 0.2.0-alpha.1161

No changes in this release.

## 0.2.0-alpha.1160

No changes in this release.

## 0.2.0-alpha.1159

No changes in this release.

## 0.2.0-alpha.1158

No changes in this release.

## 0.2.0-alpha.1157

No changes in this release.

## 0.2.0-alpha.1156

No changes in this release.

## 0.2.0-alpha.1155

No changes in this release.

## 0.2.0-alpha.1154

No changes in this release.

## 0.2.0-alpha.1153

No changes in this release.

## 0.2.0-alpha.1152

No changes in this release.

## 0.2.0-alpha.1151

No changes in this release.

## 0.2.0-alpha.1150

No changes in this release.

## 0.2.0-alpha.1149

No changes in this release.

## 0.2.0-alpha.1148

No changes in this release.

## 0.2.0-alpha.1147

No changes in this release.

## 0.2.0-alpha.1146

No changes in this release.

## 0.2.0-alpha.1145

No changes in this release.

## 0.2.0-alpha.1144

No changes in this release.

## 0.2.0-alpha.1143

No changes in this release.

## 0.2.0-alpha.1142

No changes in this release.

## 0.2.0-alpha.1141

No changes in this release.

## 0.2.0-alpha.1140

No changes in this release.

## 0.2.0-alpha.1139

No changes in this release.

## 0.2.0-alpha.1138

No changes in this release.

## 0.2.0-alpha.1137

No changes in this release.

## 0.2.0-alpha.1136

No changes in this release.

## 0.2.0-alpha.1135

No changes in this release.

## 0.2.0-alpha.1134

No changes in this release.

## 0.2.0-alpha.1133

No changes in this release.

## 0.2.0-alpha.1132

No changes in this release.

## 0.2.0-alpha.1131

No changes in this release.

## 0.2.0-alpha.1130

No changes in this release.

## 0.2.0-alpha.1129

No changes in this release.

## 0.2.0-alpha.1128

No changes in this release.

## 0.2.0-alpha.1127

No changes in this release.

## 0.2.0-alpha.1126

No changes in this release.

## 0.2.0-alpha.1125

No changes in this release.

## 0.2.0-alpha.1124

No changes in this release.

## 0.2.0-alpha.1123

No changes in this release.

## 0.2.0-alpha.1122

No changes in this release.

## 0.2.0-alpha.1121

No changes in this release.

## 0.2.0-alpha.1120

No changes in this release.

## 0.2.0-alpha.1119

No changes in this release.

## 0.2.0-alpha.1118

No changes in this release.

## 0.2.0-alpha.1117

No changes in this release.

## 0.2.0-alpha.1116

No changes in this release.

## 0.2.0-alpha.1115

No changes in this release.

## 0.2.0-alpha.1114

No changes in this release.

## 0.2.0-alpha.1113

No changes in this release.

## 0.2.0-alpha.1112

No changes in this release.

## 0.2.0-alpha.1111

No changes in this release.

## 0.2.0-alpha.1110

No changes in this release.

## 0.2.0-alpha.1109

No changes in this release.

## 0.2.0-alpha.1108

No changes in this release.

## 0.2.0-alpha.1107

No changes in this release.

## 0.2.0-alpha.1106

No changes in this release.

## 0.2.0-alpha.1105

No changes in this release.

## 0.2.0-alpha.1104

No changes in this release.

## 0.2.0-alpha.1103

No changes in this release.

## 0.2.0-alpha.1102

No changes in this release.

## 0.2.0-alpha.1101

No changes in this release.

## 0.2.0-alpha.1100

No changes in this release.

## 0.2.0-alpha.1099

No changes in this release.

## 0.2.0-alpha.1098

No changes in this release.

## 0.2.0-alpha.1097

No changes in this release.

## 0.2.0-alpha.1096

No changes in this release.

## 0.2.0-alpha.1095

No changes in this release.

## 0.2.0-alpha.1094

No changes in this release.

## 0.2.0-alpha.1093

No changes in this release.

## 0.2.0-alpha.1092

No changes in this release.

## 0.2.0-alpha.1091

No changes in this release.

## 0.2.0-alpha.1090

No changes in this release.

## 0.2.0-alpha.1089

No changes in this release.

## 0.2.0-alpha.1088

No changes in this release.

## 0.2.0-alpha.1087

No changes in this release.

## 0.2.0-alpha.1086

No changes in this release.

## 0.2.0-alpha.1085

No changes in this release.

## 0.2.0-alpha.1084

No changes in this release.

## 0.2.0-alpha.1083

No changes in this release.

## 0.2.0-alpha.1082

No changes in this release.

## 0.2.0-alpha.1081

No changes in this release.

## 0.2.0-alpha.1080

No changes in this release.

## 0.2.0-alpha.1079

No changes in this release.

## 0.2.0-alpha.1078

No changes in this release.

## 0.2.0-alpha.1077

No changes in this release.

## 0.2.0-alpha.1076

No changes in this release.

## 0.2.0-alpha.1075

No changes in this release.

## 0.2.0-alpha.1074

No changes in this release.

## 0.2.0-alpha.1073

No changes in this release.

## 0.2.0-alpha.1072

No changes in this release.

## 0.2.0-alpha.1071

No changes in this release.

## 0.2.0-alpha.1070

No changes in this release.

## 0.2.0-alpha.1069

### Patch Changes

- [#1564](https://github.com/rizom-ai/brains/pull/1564) [`3c21835`](https://github.com/rizom-ai/brains/commit/3c2183583b28982c1668883885cfa6923370e9be) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Neovim checks the `brain` version before syncing, reports failed starts and stops trying automatically after repeated failures. Sync and deletion prompts offer No first. If you decline deletions, `brain vault` explains how to restart sync to review them again without running a second copy against the same folder.

## 0.2.0-alpha.1068

No changes in this release.

## 0.2.0-alpha.1067

No changes in this release.

## 0.2.0-alpha.1066

No changes in this release.

## 0.2.0-alpha.1065

No changes in this release.

## 0.2.0-alpha.1064

No changes in this release.

## 0.2.0-alpha.1063

No changes in this release.

## 0.2.0-alpha.1062

No changes in this release.

## 0.2.0-alpha.1061

No changes in this release.

## 0.2.0-alpha.1060

No changes in this release.

## 0.2.0-alpha.1059

No changes in this release.

## 0.2.0-alpha.1058

No changes in this release.

## 0.2.0-alpha.1057

No changes in this release.

## 0.2.0-alpha.1056

No changes in this release.

## 0.2.0-alpha.1055

No changes in this release.

## 0.2.0-alpha.1054

No changes in this release.

## 0.2.0-alpha.1053

No changes in this release.

## 0.2.0-alpha.1052

No changes in this release.

## 0.2.0-alpha.1051

No changes in this release.

## 0.2.0-alpha.1050

No changes in this release.

## 0.2.0-alpha.1049

No changes in this release.

## 0.2.0-alpha.1048

No changes in this release.

## 0.2.0-alpha.1047

No changes in this release.

## 0.2.0-alpha.1046

No changes in this release.

## 0.2.0-alpha.1045

No changes in this release.

## 0.2.0-alpha.1044

No changes in this release.

## 0.2.0-alpha.1043

No changes in this release.

## 0.2.0-alpha.1042

No changes in this release.

## 0.2.0-alpha.1041

No changes in this release.

## 0.2.0-alpha.1040

No changes in this release.

## 0.2.0-alpha.1039

No changes in this release.

## 0.2.0-alpha.1038

No changes in this release.

## 0.2.0-alpha.1037

No changes in this release.

## 0.2.0-alpha.1036

No changes in this release.

## 0.2.0-alpha.1035

No changes in this release.

## 0.2.0-alpha.1034

No changes in this release.

## 0.2.0-alpha.1033

No changes in this release.

## 0.2.0-alpha.1032

No changes in this release.

## 0.2.0-alpha.1031

No changes in this release.

## 0.2.0-alpha.1030

No changes in this release.

## 0.2.0-alpha.1029

No changes in this release.

## 0.2.0-alpha.1028

No changes in this release.

## 0.2.0-alpha.1027

No changes in this release.

## 0.2.0-alpha.1026

No changes in this release.

## 0.2.0-alpha.1025

No changes in this release.

## 0.2.0-alpha.1024

No changes in this release.

## 0.2.0-alpha.1023

No changes in this release.

## 0.2.0-alpha.1022

No changes in this release.

## 0.2.0-alpha.1021

No changes in this release.

## 0.2.0-alpha.1020

No changes in this release.

## 0.2.0-alpha.1019

No changes in this release.

## 0.2.0-alpha.1018

No changes in this release.

## 0.2.0-alpha.1017

No changes in this release.

## 0.2.0-alpha.1016

No changes in this release.

## 0.2.0-alpha.1015

No changes in this release.

## 0.2.0-alpha.1014

No changes in this release.

## 0.2.0-alpha.1013

No changes in this release.

## 0.2.0-alpha.1012

No changes in this release.

## 0.2.0-alpha.1011

No changes in this release.

## 0.2.0-alpha.1010

No changes in this release.

## 0.2.0-alpha.1009

No changes in this release.

## 0.2.0-alpha.1008

No changes in this release.

## 0.2.0-alpha.1007

No changes in this release.

## 0.2.0-alpha.1006

No changes in this release.

## 0.2.0-alpha.1005

No changes in this release.

## 0.2.0-alpha.1004

No changes in this release.

## 0.2.0-alpha.1003

No changes in this release.

## 0.2.0-alpha.1002

No changes in this release.

## 0.2.0-alpha.1001

No changes in this release.

## 0.2.0-alpha.1000

No changes in this release.

## 0.2.0-alpha.999

No changes in this release.

## 0.2.0-alpha.998

No changes in this release.

## 0.2.0-alpha.997

No changes in this release.

## 0.2.0-alpha.996

No changes in this release.

## 0.2.0-alpha.995

No changes in this release.

## 0.2.0-alpha.994

No changes in this release.

## 0.2.0-alpha.993

No changes in this release.

## 0.2.0-alpha.992

No changes in this release.

## 0.2.0-alpha.991

No changes in this release.

## 0.2.0-alpha.990

No changes in this release.

## 0.2.0-alpha.989

No changes in this release.

## 0.2.0-alpha.988

No changes in this release.

## 0.2.0-alpha.987

No changes in this release.

## 0.2.0-alpha.986

No changes in this release.

## 0.2.0-alpha.985

No changes in this release.

## 0.2.0-alpha.984

No changes in this release.

## 0.2.0-alpha.983

No changes in this release.

## 0.2.0-alpha.982

No changes in this release.

## 0.2.0-alpha.981

No changes in this release.

## 0.2.0-alpha.980

No changes in this release.

## 0.2.0-alpha.979

No changes in this release.

## 0.2.0-alpha.978

No changes in this release.

## 0.2.0-alpha.977

No changes in this release.

## 0.2.0-alpha.976

No changes in this release.

## 0.2.0-alpha.975

No changes in this release.

## 0.2.0-alpha.974

No changes in this release.

## 0.2.0-alpha.973

No changes in this release.

## 0.2.0-alpha.972

No changes in this release.

## 0.2.0-alpha.971

No changes in this release.

## 0.2.0-alpha.970

No changes in this release.

## 0.2.0-alpha.969

No changes in this release.

## 0.2.0-alpha.968

No changes in this release.

## 0.2.0-alpha.967

No changes in this release.

## 0.2.0-alpha.966

No changes in this release.

## 0.2.0-alpha.965

No changes in this release.

## 0.2.0-alpha.964

No changes in this release.

## 0.2.0-alpha.963

No changes in this release.

## 0.2.0-alpha.962

No changes in this release.

## 0.2.0-alpha.961

No changes in this release.

## 0.2.0-alpha.960

No changes in this release.

## 0.2.0-alpha.959

No changes in this release.

## 0.2.0-alpha.958

No changes in this release.

## 0.2.0-alpha.957

No changes in this release.

## 0.2.0-alpha.956

No changes in this release.

## 0.2.0-alpha.955

No changes in this release.

## 0.2.0-alpha.954

No changes in this release.

## 0.2.0-alpha.953

No changes in this release.

## 0.2.0-alpha.952

No changes in this release.

## 0.2.0-alpha.951

No changes in this release.

## 0.2.0-alpha.950

No changes in this release.

## 0.2.0-alpha.949

No changes in this release.

## 0.2.0-alpha.948

No changes in this release.

## 0.2.0-alpha.947

No changes in this release.

## 0.2.0-alpha.946

No changes in this release.

## 0.2.0-alpha.945

No changes in this release.

## 0.2.0-alpha.944

No changes in this release.

## 0.2.0-alpha.943

No changes in this release.

## 0.2.0-alpha.942

No changes in this release.

## 0.2.0-alpha.941

No changes in this release.

## 0.2.0-alpha.940

No changes in this release.

## 0.2.0-alpha.939

No changes in this release.

## 0.2.0-alpha.938

No changes in this release.

## 0.2.0-alpha.937

No changes in this release.

## 0.2.0-alpha.936

No changes in this release.

## 0.2.0-alpha.935

No changes in this release.

## 0.2.0-alpha.934

No changes in this release.

## 0.2.0-alpha.933

No changes in this release.

## 0.2.0-alpha.932

No changes in this release.

## 0.2.0-alpha.931

### Patch Changes

- [#1327](https://github.com/rizom-ai/brains/pull/1327) [`3cf043c`](https://github.com/rizom-ai/brains/commit/3cf043c60185e58aeb478b449903af4ad6a804f0) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Following a link to another brain's entry now opens what your brain can show you, not only a page.

  - **A copy your brain holds opens from here.** When your brain keeps a shared copy of the entry a link names, following the link opens that copy without asking the other brain: in Studio, the copy's entry, read-only; in Obsidian and Neovim, its file at `@brain/type/id.md`. A copy whose owner stopped sharing it does not count, and the copy's own visibility decides who sees it.
  - **An entry a trusted brain shares with yours opens as its text.** When a brain that trusts yours shares an entry with it and your brain keeps no copy, following a link to it shows the entry's text, read-only: in Neovim, in a buffer named `brain://@brain/type/id`; in Obsidian, in a window over your note; in Studio, in a new tab. Only people at trusted or above see it, as with shared copies. Nothing of it is kept.
  - **Older editors keep working as before.** The drive's `.brain/resolve` gives copies and shared text only to an editor that asks for them with `readable=1`. An older Obsidian or Neovim plugin, or an older `brain vault`, gets the same answers as before: a page, or that there is none.

## 0.2.0-alpha.930

### Patch Changes

- [#1322](https://github.com/rizom-ai/brains/pull/1322) [`fe692e7`](https://github.com/rizom-ai/brains/commit/fe692e7ad571a1ebf608480c7cb02cd95c0c7944) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Another brain's entry now has one address everywhere: `@brain/type/id`, as in a link like `[[@yeehaa.io/post/x]]`.

  - **References and shared copies hold that address.** Their `sourceBrain`, `sourceEntityType` and `sourceEntityId` fields are replaced by one `address` field. A reference keeps `sourceUri` as where it came from. Your stored references and shared copies are moved to the new form once, when the brain starts after this update; nothing else about them changes. A reference's brain is the domain its author's `did:web` names, or else the host of its page.
  - **Shared copies on the drive.** A copy of another brain's entry sits on the drive and in a synced vault at its address, `@brain/type/id.md`, as its owner wrote it. A link to the entry then opens the copy in Obsidian and Neovim, read-only. The drive refuses to save, delete or add anything there, and the vault puts back any edit made there. Connected brains' own records (`agent/`) are no longer on the drive.
  - **Shared entries resolve between trusted brains.** A link to an entry another brain shares with yours, not only a public one, now resolves when that brain trusts yours. Brains from before this update answer as they did.
  - **A link that stops resolving is flagged in the Inbox.** When an entry a link points at is gone, or its brain stops answering, the Inbox says so. The link itself is left as you wrote it.

## 0.2.0-alpha.929

No changes in this release.

## 0.2.0-alpha.928

No changes in this release.

## 0.2.0-alpha.927

No changes in this release.

## 0.2.0-alpha.926

No changes in this release.

## 0.2.0-alpha.925

No changes in this release.

## 0.2.0-alpha.924

No changes in this release.

## 0.2.0-alpha.923

No changes in this release.

## 0.2.0-alpha.922

No changes in this release.

## 0.2.0-alpha.921

No changes in this release.

## 0.2.0-alpha.920

No changes in this release.

## 0.2.0-alpha.919

No changes in this release.

## 0.2.0-alpha.918

### Patch Changes

- [#1308](https://github.com/rizom-ai/brains/pull/1308) [`19122c2`](https://github.com/rizom-ai/brains/commit/19122c27d0473ac7363131f02daeb9b8e4291cdc) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Related can show what the brains yours is connected with hold near the note you are in, when you turn it on.

  - It is off by default, and nothing leaves your brain while it is off. Turn it on per editor: **Related across connected brains** in Obsidian's plugin settings, `related = { other_brains = true }` in Neovim's setup.
  - When it is on, the related panel or pane lists their entries under "Other brains", below your own brain's, each marked with its brain. A click in Obsidian, or Enter in Neovim, opens one as a link to it opens.
  - Your brain asks them with the note's title and opening, at most 500 characters in all, never the whole note. It asks only after you have stayed on a note for two seconds, and once until you save the note. A brain that is busy or does not answer is named there, and not asked again for now.
  - The drive's `.brain/related` takes `&brains=all`, or a comma list of domains, as `.brain/search` does, and answers with `others`, `notAnswering` and `busy`; `brain vault --json` passes `brains` on in a `related` line.

## 0.2.0-alpha.917

### Patch Changes

- [#1305](https://github.com/rizom-ai/brains/pull/1305) [`f9c463e`](https://github.com/rizom-ai/brains/commit/f9c463ea0e8609c0912f941c0fe5ba7306f64cc2) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A source your brain's answer drew from another brain now opens as a link to that brain's entry does.

  - When your brain asks a brain it is connected with, each source that brain cites carries its address, `@yeehaa.io/post/scale`, made from that brain's domain and the entry's type and id.
  - In Neovim's Ask pane such a source shows its address. Enter opens it as `gf` opens a link to it: its page in the browser, or why it cannot open. `i` on it inserts `[[@yeehaa.io/post/scale|Its Title]]` at the cursor in the note beside the pane.
  - In Obsidian's Ask panel a click on such a source opens it the same way, and **Insert link** puts that link at the cursor in your note.
  - In Studio's chat a source with a page still opens that page. One without a page opens through its address, in a new tab.
  - The drive's Ask answer gives such a source as `address` beside its `url`, never as a file of yours; `brain vault --json` passes it on.

## 0.2.0-alpha.916

### Patch Changes

- [#1299](https://github.com/rizom-ai/brains/pull/1299) [`db7735f`](https://github.com/rizom-ai/brains/commit/db7735f58704c5b911775c6e31f5799203036fdf) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Link to an entry of a brain yours is connected with, from your editor: `[[@yeehaa.io/post/scale|Scale Without a Center]]`.

  - In Neovim, type `[[@` and completion offers the brains yours is connected with. Pick one and type a few words: completion offers that brain's entries, and picking one writes the link with its title. `gf` on such a link opens the entry's page in the browser, or says that its brain does not answer or shows no such entry.
  - In Obsidian, the same after `[[@`. Clicking such a link opens the entry's page in the browser, where Obsidian would otherwise make a new file of it.
  - In Studio's editor, a ⌘-click on such a link opens the entry's page in a new tab.
  - The page comes from what your brain last heard of a link you saved, or from asking that brain now. Only the words you type are sent to it.
  - The drive answers `.brain/brains` with the brains you may link to and `.brain/resolve?address=@brain/type/id` with an entry's title and page; `brain vault --json` passes both on as `brains` and `resolve` lines.

## 0.2.0-alpha.915

No changes in this release.

## 0.2.0-alpha.914

No changes in this release.

## 0.2.0-alpha.913

No changes in this release.

## 0.2.0-alpha.912

No changes in this release.

## 0.2.0-alpha.911

No changes in this release.

## 0.2.0-alpha.910

No changes in this release.

## 0.2.0-alpha.909

### Patch Changes

- [#1297](https://github.com/rizom-ai/brains/pull/1297) [`ad7eec6`](https://github.com/rizom-ai/brains/commit/ad7eec601ed0f88066c6fa6cc128b4ebf87b0753) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Search the brains yours is connected with, from your editor.

  - In Neovim, `:Brain search! tea ceremonies` searches your brain and every brain it is connected with. Their entries follow yours in the quickfix list, each marked with its brain (`@yeehaa.io  Tea Ceremonies`); Enter on one opens its page in the browser, or says it has none. `:Telescope rizom_brain search across=true` picks from the same.
  - A brain that does not answer within five seconds is named as not answering, and one past its limits as busy; your brain leaves a busy one alone until it takes searches again.
  - Only the words you typed leave your brain, never your notes. No AI model runs on either side.
  - Any brain may search yours: it finds your public, published entries, and your shared ones too when your brain trusts it, each as its title, the passage that matched and its page, never its text.
  - Your brain sets what being searched costs it: at most 60 searches an hour from any one brain (`a2a.searchesPerCallerPerHour`), and each counts against the daily allowance of public questions (`a2a.publicAsks`). Past either, a search is answered as busy.
  - `brain vault --json` takes `brains` on a `search` line (`all`, or a comma list of domains) and answers with what each brain found.

## 0.2.0-alpha.908

No changes in this release.

## 0.2.0-alpha.907

No changes in this release.

## 0.2.0-alpha.906

No changes in this release.

## 0.2.0-alpha.905

No changes in this release.

## 0.2.0-alpha.904

No changes in this release.

## 0.2.0-alpha.903

No changes in this release.

## 0.2.0-alpha.902

No changes in this release.

## 0.2.0-alpha.901

No changes in this release.

## 0.2.0-alpha.900

No changes in this release.

## 0.2.0-alpha.899

No changes in this release.

## 0.2.0-alpha.898

No changes in this release.

## 0.2.0-alpha.897

No changes in this release.

## 0.2.0-alpha.896

No changes in this release.

## 0.2.0-alpha.895

No changes in this release.

## 0.2.0-alpha.894

No changes in this release.

## 0.2.0-alpha.893

No changes in this release.

## 0.2.0-alpha.892

No changes in this release.

## 0.2.0-alpha.891

No changes in this release.

## 0.2.0-alpha.890

No changes in this release.

## 0.2.0-alpha.889

No changes in this release.

## 0.2.0-alpha.888

No changes in this release.

## 0.2.0-alpha.887

No changes in this release.

## 0.2.0-alpha.886

No changes in this release.

## 0.2.0-alpha.885

No changes in this release.

## 0.2.0-alpha.884

No changes in this release.

## 0.2.0-alpha.883

No changes in this release.

## 0.2.0-alpha.882

No changes in this release.

## 0.2.0-alpha.881

No changes in this release.

## 0.2.0-alpha.880

No changes in this release.

## 0.2.0-alpha.879

No changes in this release.

## 0.2.0-alpha.878

No changes in this release.

## 0.2.0-alpha.877

No changes in this release.

## 0.2.0-alpha.876

No changes in this release.

## 0.2.0-alpha.875

No changes in this release.

## 0.2.0-alpha.874

No changes in this release.

## 0.2.0-alpha.873

No changes in this release.

## 0.2.0-alpha.872

No changes in this release.

## 0.2.0-alpha.871

No changes in this release.

## 0.2.0-alpha.870

No changes in this release.

## 0.2.0-alpha.869

No changes in this release.

## 0.2.0-alpha.868

No changes in this release.

## 0.2.0-alpha.867

No changes in this release.

## 0.2.0-alpha.866

No changes in this release.

## 0.2.0-alpha.865

No changes in this release.

## 0.2.0-alpha.864

No changes in this release.

## 0.2.0-alpha.863

No changes in this release.

## 0.2.0-alpha.862

No changes in this release.

## 0.2.0-alpha.861

No changes in this release.

## 0.2.0-alpha.860

No changes in this release.

## 0.2.0-alpha.859

No changes in this release.

## 0.2.0-alpha.858

No changes in this release.

## 0.2.0-alpha.857

No changes in this release.

## 0.2.0-alpha.856

No changes in this release.

## 0.2.0-alpha.855

No changes in this release.

## 0.2.0-alpha.854

No changes in this release.

## 0.2.0-alpha.853

No changes in this release.

## 0.2.0-alpha.852

No changes in this release.

## 0.2.0-alpha.851

No changes in this release.

## 0.2.0-alpha.850

No changes in this release.

## 0.2.0-alpha.849

No changes in this release.

## 0.2.0-alpha.848

No changes in this release.

## 0.2.0-alpha.847

No changes in this release.

## 0.2.0-alpha.846

No changes in this release.

## 0.2.0-alpha.845

No changes in this release.

## 0.2.0-alpha.844

No changes in this release.

## 0.2.0-alpha.843

No changes in this release.

## 0.2.0-alpha.842

No changes in this release.

## 0.2.0-alpha.841

No changes in this release.

## 0.2.0-alpha.840

No changes in this release.

## 0.2.0-alpha.839

No changes in this release.

## 0.2.0-alpha.838

No changes in this release.

## 0.2.0-alpha.837

No changes in this release.

## 0.2.0-alpha.836

No changes in this release.

## 0.2.0-alpha.835

No changes in this release.

## 0.2.0-alpha.834

No changes in this release.

## 0.2.0-alpha.833

No changes in this release.

## 0.2.0-alpha.832

No changes in this release.

## 0.2.0-alpha.831

No changes in this release.

## 0.2.0-alpha.830

No changes in this release.

## 0.2.0-alpha.829

No changes in this release.

## 0.2.0-alpha.828

No changes in this release.

## 0.2.0-alpha.827

No changes in this release.

## 0.2.0-alpha.826

No changes in this release.

## 0.2.0-alpha.825

No changes in this release.

## 0.2.0-alpha.824

No changes in this release.

## 0.2.0-alpha.823

No changes in this release.

## 0.2.0-alpha.822

No changes in this release.

## 0.2.0-alpha.821

No changes in this release.

## 0.2.0-alpha.820

No changes in this release.

## 0.2.0-alpha.819

No changes in this release.

## 0.2.0-alpha.818

No changes in this release.

## 0.2.0-alpha.817

No changes in this release.

## 0.2.0-alpha.816

No changes in this release.

## 0.2.0-alpha.815

No changes in this release.
