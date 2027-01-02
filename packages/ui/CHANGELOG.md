# @rizom/brain-ui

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

### Patch Changes

- [#2192](https://github.com/rizom-ai/brains/pull/2192) [`4d1b89d`](https://github.com/rizom-ai/brains/commit/4d1b89dcc0a89a1088b561afbb20a8554ddb71ba) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A newsletter or social post that may already have gone out is no longer shown as failed with a plain **Retry**. When the provider never answers, or the brain stops before it does, the entry says **May have gone out**. Queueing, retrying and publishing it are refused, also after a restart or an edit of its status. **Send again…** in Studio, or `send-again` in Chat and the CLI, sends it after a confirmation that says it may go out twice. Before that the brain asks Buttondown or Bluesky whether it went out, and sends nothing if it did. Resend and LinkedIn cannot be asked, so check there first.

  Buttondown's answers are read as its API documents them. A newsletter it accepted with a status such as `in_flight`, or without a publish date, was marked failed before, and a retry mailed every subscriber again.

  Mail to an SMTP relay that refuses the connection was treated as possibly delivered and held back for 24 hours. It counts as not sent now, and the next try sends it.

  Package authors: a provider throws `PublishNotSentError` when a publish certainly did not go out; any other error means nobody knows. Add `unconfirmed` to the `status` values of a type that publishes elsewhere, and `findPublished` to a provider that can look up what it sent.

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

### Patch Changes

- [#2176](https://github.com/rizom-ai/brains/pull/2176) [`90d4ede`](https://github.com/rizom-ai/brains/commit/90d4edecb7a182e9be7ef035bf4c5ef682275c58) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A topic's page shows the topic's Markdown as headings, lists and links instead of its source, and a script in the topic's text no longer runs on the site. The same holds for decks: a script in a Mermaid diagram, in a slide's `data-notes` or behind a slide as `data-background-iframe` no longer runs. Diagrams draw as before, notes show as text, and a slide can still frame a web page. A paperstage whose `actionHref` is a `javascript:` or `data:` address shows no action.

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

No changes in this release.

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

No changes in this release.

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

### Patch Changes

- [#1985](https://github.com/rizom-ai/brains/pull/1985) [`6c20885`](https://github.com/rizom-ai/brains/commit/6c20885ebed88e5dac4bdd81384bf5eb6c2e06b6) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A new brain no longer starts with a public note about its own seed content. `brain init` explains `seed-content/` in the project's `README.md` instead. A brain that already has the note ("Personal Brain Seed Content", "Brain Seed Content", "Headless Brain Seed Content" or "Team seed content") keeps it; delete it like any other note.

  The professional home page links an area of expertise only when the site has a topic page for it, and shows the others as text instead of dead links.

  Saving an image's or document's details in Studio while someone else changes it is reported as a conflict instead of as saved.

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

No changes in this release.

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

### Patch Changes

- [#1581](https://github.com/rizom-ai/brains/pull/1581) [`2fca348`](https://github.com/rizom-ai/brains/commit/2fca348baaf9a2742fa04482656a346f756cf4fa) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Newsletter signup now gives new and existing subscribers the same response, without revealing an address, subscriber ID or membership status. The public form limits signup attempts to 100 per hour across all visitors. Admins can still see subscriber details and manage the list.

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

### Patch Changes

- [#1688](https://github.com/rizom-ai/brains/pull/1688) [`1d199f9`](https://github.com/rizom-ai/brains/commit/1d199f9a9c43fde18dba1d131c73028c4e59e9bf) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Brains now need Bun 1.5.0 or later. Every `brain` command stops on an older Bun and names the version it found, and the packages declare `bun >=1.5.0` in `engines`. Packages from `brain package create` typecheck with `bun check`, Bun's built-in type checker: their `check` script is `bun check --no-script --declaration && bun check --no-script --declaration -p tsconfig.test.json`. Their `build` still runs `tsc`, which writes the declarations. To move an existing package over, copy the new `check` script.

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

No changes in this release.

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

No changes in this release.

## 0.2.0-alpha.930

No changes in this release.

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

No changes in this release.

## 0.2.0-alpha.917

### Patch Changes

- [#1306](https://github.com/rizom-ai/brains/pull/1306) [`a5a4fc2`](https://github.com/rizom-ai/brains/commit/a5a4fc29440e2f6f7ed042d31fbb85981dc46ec8) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The newsletter signup in a site's footer is easier to read: its small label is a little larger and in the site's muted text color instead of a faded accent. Filled buttons set their words in the color each theme picks to read on its accent, and a hovered button's color shifts away from its words instead of toward them, so the words stay readable at rest and under the pointer in light and dark mode. Themes that don't pick their own colors look the same at rest.

## 0.2.0-alpha.916

No changes in this release.

## 0.2.0-alpha.915

### Patch Changes

- [#1302](https://github.com/rizom-ai/brains/pull/1302) [`454aee9`](https://github.com/rizom-ai/brains/commit/454aee97746485f80e31525f1f61c5bce1316be3) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Small words in a site's accent color (labels, links, dates, the current page in a list, words that light up on hover) can use a deeper shade of the accent when the accent itself is too light to read at that size. Large headings, buttons, borders and other colored shapes keep the accent itself. Themes that don't name a deeper shade look exactly as before.

## 0.2.0-alpha.914

No changes in this release.

## 0.2.0-alpha.913

No changes in this release.

## 0.2.0-alpha.912

No changes in this release.

## 0.2.0-alpha.911

### Patch Changes

- [#1296](https://github.com/rizom-ai/brains/pull/1296) [`7606608`](https://github.com/rizom-ai/brains/commit/76066082b68edb22bd50ec9c4d0441424247b8e2) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The dashboard explains itself:

  - Plain words for the maps: "Topics", "placed by meaning", "Reference" and "Other"; on the network "Connected agents", "This brain", "seen through a peer" and "group".
  - The knowledge map says how many of the public entries it holds, and an empty map or network drops its legend and zeros. An empty network says how to connect one instead of an amber "Waiting".
  - On a tablet the topic index sits under the map, so the map keeps its size. Crowded labels stay near their topic, and two shortened labels never read the same.
  - System says each thing once: one health band, empty maps as a state rather than a fault, no repeated entity counts.
  - "What is this" says what a brain is; "What I hold" adds up the rest past four types; linked rows carry an arrow.

## 0.2.0-alpha.910

No changes in this release.

## 0.2.0-alpha.909

No changes in this release.

## 0.2.0-alpha.908

No changes in this release.

## 0.2.0-alpha.907

### Patch Changes

- [#1293](https://github.com/rizom-ai/brains/pull/1293) [`1316e87`](https://github.com/rizom-ai/brains/commit/1316e8753c4ca20e845f589989d29f68a2087552) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The agent and knowledge maps can be used without seeing the drawing or holding a mouse.

  - Under the agent map, on the dashboard and on the site, a "List of agents" button opens a list of every agent the map draws, nearest first, with its status (approved, pending review, archived, or a sighting and who introduced it), its kind, its distance and its constellation.
  - On a phone, the dashboard's maps can be scrolled sideways from the keyboard: Tab reaches the map, which shows a focus ring, and the arrow keys pan it. Where a map fits its card, Tab passes it by.
  - The agents on the map no longer take keyboard focus one by one inside the drawing, where a screen reader could not name them. Pointing at or tapping an agent still shows its details.
  - On a site with no theme, the agent section's button and accents use a darker amber, so the button's text is easy to read.
  - On the site, the agent map is drawn as a block again, without a few pixels of extra space under it.

## 0.2.0-alpha.906

### Patch Changes

- [#1292](https://github.com/rizom-ai/brains/pull/1292) [`4450e7b`](https://github.com/rizom-ai/brains/commit/4450e7b86067b3354583675ad7ed7902fea31d43) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Names on the agent map and the knowledge map site sections are readable at every screen width.

  - The names on both maps used to shrink with the map: on a phone they were 3 to 5 pixels tall, and on a wide screen 5 to 8. They now render at the site's small text size, never below 11 pixels, on a phone, a tablet and a desktop. This needs no script.
  - On a narrow screen, a name that does not fit is left off the map, not shrunk or set over another name. The map's tooltips and the agents page still carry every agent's name.
  - A topic's name on the knowledge map sits on its own territory, not beside a neighbor's.
  - The knowledge map's key moves under the map as text, in the same size, and wraps on a narrow screen.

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

### Patch Changes

- [#1275](https://github.com/rizom-ai/brains/pull/1275) [`1fd0246`](https://github.com/rizom-ai/brains/commit/1fd0246b9ef7af2b5fbb6d27d693687c9fe807c1) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Words on colored buttons and small colored labels meet WCAG AA contrast (4.5:1):

  - In the Rizom theme's dark mode, words on the bright amber (the public dashboard's Ask button, Studio's buttons, forms) are dark instead of white. In light mode the amber is a shade deeper, so white words on it and amber text on paper both read clearly.
  - The docs pages' main button sets its words in the theme's ink for the accent instead of always white, which was hard to read on a bright accent.
  - A site footer's column labels use the full accent color instead of a faded one.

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

### Minor Changes

- [#1159](https://github.com/rizom-ai/brains/pull/1159) [`20470e1`](https://github.com/rizom-ai/brains/commit/20470e18a37d7fc60d82f184b414f2bd8f373a27) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Links to entries are written one way everywhere, `[[type/id|words]]`, the form Obsidian follows to the entry's file:

  - **Writing in Studio.** ⌘K, or the formatting bar's link button, searches the brain's entries by title, or takes a web address. A chosen entry is written as `[[type/id|words]]`. Live preview draws it as its words, and ⌘-click opens the entry.
  - **Reading in Studio.** Rendered Markdown links each entry to its Studio page. A short `[[id]]` is found when it is followed.
  - **The site.** Each link to an entry with a page becomes a link to that page. A link to one without a page shows as its words, and no `[[…]]` reaches a reader.
  - **Refine.** When Refine uses up an entry, links to it, short or full, point at what it wrote, in the full form.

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

## 0.2.0-alpha.814

No changes in this release.

## 0.2.0-alpha.813

No changes in this release.

## 0.2.0-alpha.812

No changes in this release.

## 0.2.0-alpha.811

No changes in this release.

## 0.2.0-alpha.810

No changes in this release.

## 0.2.0-alpha.809

No changes in this release.

## 0.2.0-alpha.808

No changes in this release.

## 0.2.0-alpha.807

No changes in this release.

## 0.2.0-alpha.806

No changes in this release.

## 0.2.0-alpha.805

No changes in this release.

## 0.2.0-alpha.804

No changes in this release.

## 0.2.0-alpha.803

No changes in this release.

## 0.2.0-alpha.802

No changes in this release.

## 0.2.0-alpha.801

No changes in this release.

## 0.2.0-alpha.800

No changes in this release.

## 0.2.0-alpha.799

No changes in this release.

## 0.2.0-alpha.798

No changes in this release.

## 0.2.0-alpha.797

No changes in this release.

## 0.2.0-alpha.796

No changes in this release.

## 0.2.0-alpha.795

No changes in this release.

## 0.2.0-alpha.794

No changes in this release.

## 0.2.0-alpha.793

No changes in this release.

## 0.2.0-alpha.792

No changes in this release.

## 0.2.0-alpha.791

No changes in this release.

## 0.2.0-alpha.790

No changes in this release.

## 0.2.0-alpha.789

No changes in this release.

## 0.2.0-alpha.788

No changes in this release.

## 0.2.0-alpha.787

No changes in this release.

## 0.2.0-alpha.786

No changes in this release.

## 0.2.0-alpha.785

No changes in this release.

## 0.2.0-alpha.784

No changes in this release.

## 0.2.0-alpha.783

No changes in this release.

## 0.2.0-alpha.782

No changes in this release.

## 0.2.0-alpha.781

No changes in this release.

## 0.2.0-alpha.780

No changes in this release.

## 0.2.0-alpha.779

No changes in this release.

## 0.2.0-alpha.778

No changes in this release.

## 0.2.0-alpha.777

No changes in this release.

## 0.2.0-alpha.776

No changes in this release.

## 0.2.0-alpha.775

No changes in this release.

## 0.2.0-alpha.774

No changes in this release.

## 0.2.0-alpha.773

No changes in this release.

## 0.2.0-alpha.772

No changes in this release.

## 0.2.0-alpha.771

No changes in this release.

## 0.2.0-alpha.770

No changes in this release.

## 0.2.0-alpha.769

No changes in this release.

## 0.2.0-alpha.768

No changes in this release.

## 0.2.0-alpha.767

No changes in this release.

## 0.2.0-alpha.766

No changes in this release.

## 0.2.0-alpha.765

No changes in this release.

## 0.2.0-alpha.764

No changes in this release.

## 0.2.0-alpha.763

No changes in this release.

## 0.2.0-alpha.762

No changes in this release.

## 0.2.0-alpha.761

No changes in this release.

## 0.2.0-alpha.760

No changes in this release.

## 0.2.0-alpha.759

No changes in this release.

## 0.2.0-alpha.758

No changes in this release.

## 0.2.0-alpha.757

No changes in this release.

## 0.2.0-alpha.756

No changes in this release.

## 0.2.0-alpha.755

No changes in this release.

## 0.2.0-alpha.754

No changes in this release.

## 0.2.0-alpha.753

No changes in this release.

## 0.2.0-alpha.752

No changes in this release.

## 0.2.0-alpha.751

No changes in this release.

## 0.2.0-alpha.750

No changes in this release.

## 0.2.0-alpha.749

No changes in this release.

## 0.2.0-alpha.748

No changes in this release.

## 0.2.0-alpha.747

No changes in this release.

## 0.2.0-alpha.746

No changes in this release.

## 0.2.0-alpha.745

No changes in this release.

## 0.2.0-alpha.744

No changes in this release.

## 0.2.0-alpha.743

No changes in this release.

## 0.2.0-alpha.742

No changes in this release.

## 0.2.0-alpha.741

No changes in this release.

## 0.2.0-alpha.740

No changes in this release.

## 0.2.0-alpha.739

No changes in this release.

## 0.2.0-alpha.738

No changes in this release.

## 0.2.0-alpha.737

No changes in this release.

## 0.2.0-alpha.736

No changes in this release.

## 0.2.0-alpha.735

No changes in this release.

## 0.2.0-alpha.734

No changes in this release.

## 0.2.0-alpha.733

No changes in this release.

## 0.2.0-alpha.732

No changes in this release.

## 0.2.0-alpha.731

No changes in this release.

## 0.2.0-alpha.730

No changes in this release.

## 0.2.0-alpha.729

No changes in this release.

## 0.2.0-alpha.728

No changes in this release.

## 0.2.0-alpha.727

No changes in this release.

## 0.2.0-alpha.726

No changes in this release.

## 0.2.0-alpha.725

No changes in this release.

## 0.2.0-alpha.724

No changes in this release.

## 0.2.0-alpha.723

No changes in this release.

## 0.2.0-alpha.722

No changes in this release.

## 0.2.0-alpha.721

No changes in this release.

## 0.2.0-alpha.720

No changes in this release.

## 0.2.0-alpha.719

No changes in this release.

## 0.2.0-alpha.718

No changes in this release.

## 0.2.0-alpha.717

No changes in this release.

## 0.2.0-alpha.716

No changes in this release.

## 0.2.0-alpha.715

No changes in this release.

## 0.2.0-alpha.714

No changes in this release.

## 0.2.0-alpha.713

No changes in this release.

## 0.2.0-alpha.712

No changes in this release.

## 0.2.0-alpha.711

No changes in this release.

## 0.2.0-alpha.710

No changes in this release.

## 0.2.0-alpha.709

No changes in this release.

## 0.2.0-alpha.708

No changes in this release.

## 0.2.0-alpha.707

No changes in this release.

## 0.2.0-alpha.706

No changes in this release.

## 0.2.0-alpha.705

No changes in this release.

## 0.2.0-alpha.704

No changes in this release.

## 0.2.0-alpha.703

No changes in this release.

## 0.2.0-alpha.702

No changes in this release.

## 0.2.0-alpha.701

No changes in this release.

## 0.2.0-alpha.700

No changes in this release.

## 0.2.0-alpha.699

No changes in this release.

## 0.2.0-alpha.698

No changes in this release.

## 0.2.0-alpha.697

No changes in this release.

## 0.2.0-alpha.696

No changes in this release.

## 0.2.0-alpha.695

No changes in this release.

## 0.2.0-alpha.694

No changes in this release.

## 0.2.0-alpha.693

No changes in this release.

## 0.2.0-alpha.692

No changes in this release.

## 0.2.0-alpha.691

No changes in this release.

## 0.2.0-alpha.690

No changes in this release.

## 0.2.0-alpha.689

No changes in this release.

## 0.2.0-alpha.688

No changes in this release.

## 0.2.0-alpha.687

No changes in this release.

## 0.2.0-alpha.686

No changes in this release.

## 0.2.0-alpha.685

No changes in this release.

## 0.2.0-alpha.684

No changes in this release.

## 0.2.0-alpha.683

No changes in this release.

## 0.2.0-alpha.682

No changes in this release.

## 0.2.0-alpha.681

No changes in this release.

## 0.2.0-alpha.680

No changes in this release.

## 0.2.0-alpha.679

No changes in this release.

## 0.2.0-alpha.678

No changes in this release.

## 0.2.0-alpha.677

No changes in this release.

## 0.2.0-alpha.676

No changes in this release.

## 0.2.0-alpha.675

No changes in this release.

## 0.2.0-alpha.674

No changes in this release.

## 0.2.0-alpha.673

No changes in this release.

## 0.2.0-alpha.672

No changes in this release.

## 0.2.0-alpha.671

No changes in this release.

## 0.2.0-alpha.670

No changes in this release.

## 0.2.0-alpha.669

No changes in this release.

## 0.2.0-alpha.668

No changes in this release.

## 0.2.0-alpha.667

No changes in this release.

## 0.2.0-alpha.666

No changes in this release.

## 0.2.0-alpha.665

No changes in this release.

## 0.2.0-alpha.664

No changes in this release.

## 0.2.0-alpha.663

No changes in this release.

## 0.2.0-alpha.662

No changes in this release.

## 0.2.0-alpha.661

No changes in this release.

## 0.2.0-alpha.660

No changes in this release.

## 0.2.0-alpha.659

No changes in this release.

## 0.2.0-alpha.658

No changes in this release.

## 0.2.0-alpha.657

No changes in this release.

## 0.2.0-alpha.656

No changes in this release.

## 0.2.0-alpha.655

No changes in this release.

## 0.2.0-alpha.654

No changes in this release.

## 0.2.0-alpha.653

No changes in this release.

## 0.2.0-alpha.652

### Patch Changes

- [#859](https://github.com/rizom-ai/brains/pull/859) [`92b3bb7`](https://github.com/rizom-ai/brains/commit/92b3bb74eeffc14b522eb91f55e9fe9f159af195) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Every package a release publishes lands on the `latest` dist-tag, the tag third parties install. In prerelease mode changesets chose each package's tag from its registry history: `latest` while every published version was an alpha, `alpha` once any other version existed. The `0.0.0-stage` placeholder left by `@rizom/brain-ui`'s trusted-publishing bootstrap sent it to `alpha` at alpha.650 while `@rizom/brain` and `@rizom/ops` went to `latest`, so `npm install @rizom/brain-ui` got alpha.649. The publish wrapper now sets the prerelease state aside for the publish in both lanes, which leaves `latest` for every package; the thefourth site and theme, whose `latest` stayed at alpha.1 the same way, follow from their next site release.

## 0.2.0-alpha.651

No changes in this release.

## 0.2.0-alpha.650

### Patch Changes

- [#856](https://github.com/rizom-ai/brains/pull/856) [`eb649b0`](https://github.com/rizom-ai/brains/commit/eb649b00d6cbb591a531c07704e5f0d648544f21) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The brain builds while a core release has the publish manifests prepared. The release prepares every core-lane publish manifest before `changeset publish` and restores them afterwards, so `@rizom/brain`'s `prepublishOnly` build ran while `@rizom/brain-ui` exported only its published entry, and the entity templates' `@rizom/brain-ui/internal` imports no longer resolved. The alpha.649 release published `@rizom/brain-ui` and `@rizom/ops` but not `@rizom/brain`, so `@rizom/brain@0.2.0-alpha.649` will never exist; this release republishes the core group. The brain's bundle now reads first-party workspace packages from the exports their source declares, whatever state their manifest is in, and the packed compatibility run builds and packs the brain with the core-lane manifests prepared, as the release does.

## 0.2.0-alpha.649

### Patch Changes

- [#851](https://github.com/rizom-ai/brains/pull/851) [`01e357f`](https://github.com/rizom-ai/brains/commit/01e357ff95c6f8ac80f7bedcd1feeac16ca1b5a6) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `@rizom/brain-ui` is licensed under Apache-2.0, like `@rizom/site`, the published themes and the contract packages, under the repository's split licensing model; copyright Rizom B.V. A site or plugin package that installs or bundles it may be licensed however its author chooses.

- [#851](https://github.com/rizom-ai/brains/pull/851) [`64354f1`](https://github.com/rizom-ai/brains/commit/64354f10a28c2925bab8eecaaf471fae011d68c7) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `formatDate` formats in the UTC time zone as well as the `en-US` locale, so a site build renders the same dates wherever it runs. A date-only value such as `2026-03-14` was the day before on a machine west of UTC, and a time near midnight rolled over east of it. Deployed builds already ran in UTC and render as before.

- [#851](https://github.com/rizom-ai/brains/pull/851) [`a42bab8`](https://github.com/rizom-ai/brains/commit/a42bab8d76fb7dad5821d9fb7b3fff2199bfb24a) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The component library is published as `@rizom/brain-ui`, moved from the private `@brains/ui-library` workspace to `packages/ui`. It versions and releases with `@rizom/brain`. Its public entry holds the components a site or plugin view renders entities with: `Card`, `CardTitle`, `CardMetadata`, `TagsList`, `MarkdownContent` and `formatDate`, with their props and option types. It ships built JavaScript and declarations, with `react` and `react-dom` as peers and no private workspace dependency. The rest of the library stays first-party in `@rizom/brain-ui/internal`, which is not published, and every package in this repository now imports from one entry or the other. `@brains/email-workflows` and `@brains/unified-inbox` drop a dependency they never imported, and Dashboard keeps it for its tests only.

- [#851](https://github.com/rizom-ai/brains/pull/851) [`3737da6`](https://github.com/rizom-ai/brains/commit/3737da657d6bb6599f543347b45aa238f017a73a) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A site or plugin package that installs or bundles its own copy of `@rizom/brain-ui` now reads the brain's image renderer and head collector. `MarkdownContent` in such a package renders `entity://image/<id>` references as the site build's optimized images, where it used to leave the unresolved reference, and its `Head` reaches the page head. Every copy shares the two contexts through a versioned global key.

## 0.2.0-alpha.648

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.648
  - @brains/operator-view-react@0.2.0-alpha.648
  - @brains/utils@0.2.0-alpha.648
  - @brains/plugins@0.2.0-alpha.648

## 0.2.0-alpha.647

### Patch Changes

- Updated dependencies [[`5be493b`](https://github.com/rizom-ai/brains/commit/5be493b073fdffbfa34d0e7cbb5c56b3755d4710), [`881a78d`](https://github.com/rizom-ai/brains/commit/881a78d94b08a4118f9b48adb5df7af50b275476), [`52e956e`](https://github.com/rizom-ai/brains/commit/52e956e691d81534c8b95fcbc944ec9bc5c08f57), [`a2e7db7`](https://github.com/rizom-ai/brains/commit/a2e7db724ee73b295aab8270caf39559ca462242), [`8a8ff2b`](https://github.com/rizom-ai/brains/commit/8a8ff2b51b74e71441aeebff7057a768152fc0de), [`468104b`](https://github.com/rizom-ai/brains/commit/468104beef91e82a3635e582396ee4d3f0d0d47b)]:
  - @brains/plugins@0.2.0-alpha.647
  - @brains/operator-view-react@0.2.0-alpha.647
  - @brains/contracts@0.2.0-alpha.647
  - @brains/utils@0.2.0-alpha.647

## 0.2.0-alpha.646

### Patch Changes

- Updated dependencies [[`d17741e`](https://github.com/rizom-ai/brains/commit/d17741ee9a90fe7a93ee10aed0fcb7e3d326a620), [`e2c6e83`](https://github.com/rizom-ai/brains/commit/e2c6e8328fb9ba84dfed78bd63933ed33efd50b0), [`74f58e6`](https://github.com/rizom-ai/brains/commit/74f58e6a99d1b60d5323a0da623db98a43a8a8ff), [`8429386`](https://github.com/rizom-ai/brains/commit/84293863b22d4be8a5cf1ac2341fd28bd13d8573), [`0e95b92`](https://github.com/rizom-ai/brains/commit/0e95b92f0a40a3b0943d8650c77321431a04b5e9)]:
  - @brains/plugins@0.2.0-alpha.646
  - @brains/operator-view-react@0.2.0-alpha.646
  - @brains/contracts@0.2.0-alpha.646
  - @brains/utils@0.2.0-alpha.646

## 0.2.0-alpha.645

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.645
  - @brains/operator-view-react@0.2.0-alpha.645
  - @brains/utils@0.2.0-alpha.645
  - @brains/plugins@0.2.0-alpha.645

## 0.2.0-alpha.644

### Patch Changes

- Updated dependencies [[`916c62b`](https://github.com/rizom-ai/brains/commit/916c62b52017fe7c34a1ee46bd7d07f3d3d28763), [`8d9a2e1`](https://github.com/rizom-ai/brains/commit/8d9a2e1dcd4135d25c71763af4d5587e9e825c98), [`fbee77b`](https://github.com/rizom-ai/brains/commit/fbee77b9444be83e8f1282a249430da4c907ced7), [`309fed6`](https://github.com/rizom-ai/brains/commit/309fed693c3ae04ad23a279d06bca8058c1d480b), [`c33189f`](https://github.com/rizom-ai/brains/commit/c33189f0b2527fbf7419a17fca015ff418652639), [`d697803`](https://github.com/rizom-ai/brains/commit/d697803dd88bad270aeca682009b91e3ba678fcd), [`ec7c939`](https://github.com/rizom-ai/brains/commit/ec7c939a4b4389478ac4b0fe0fc7c73347356db1), [`29ac442`](https://github.com/rizom-ai/brains/commit/29ac442e4f090c25f28b1e87228a2a5fb8f467bc), [`7963f25`](https://github.com/rizom-ai/brains/commit/7963f256c4c11009fd333643bffc805a0e9119d8), [`e18c7c2`](https://github.com/rizom-ai/brains/commit/e18c7c25309f4c489f295c00890d6af9a61828e9), [`a7178d0`](https://github.com/rizom-ai/brains/commit/a7178d0d135ba4222d8d5c62736786550e1e0403), [`8e4928d`](https://github.com/rizom-ai/brains/commit/8e4928d751ff6addabfbb4b463e20dcc5543aa06), [`2302529`](https://github.com/rizom-ai/brains/commit/230252986476b8752489a681a87da122ebd6eb51), [`04b829a`](https://github.com/rizom-ai/brains/commit/04b829a4586ac2cf75a0e48d7175e73307346c30), [`4a8d3c7`](https://github.com/rizom-ai/brains/commit/4a8d3c708b793f738f7fb95d29b7d9254ccacee6), [`4f8e07e`](https://github.com/rizom-ai/brains/commit/4f8e07ea9afdd7aea384403373287698ae4371e0), [`b46228c`](https://github.com/rizom-ai/brains/commit/b46228cfa648da9e988fe4e66ad1c21876fcd135)]:
  - @brains/contracts@0.2.0-alpha.644
  - @brains/plugins@0.2.0-alpha.644
  - @brains/utils@0.2.0-alpha.644
  - @brains/operator-view-react@0.2.0-alpha.644

## 0.2.0-alpha.643

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.643
  - @brains/operator-view-react@0.2.0-alpha.643
  - @brains/utils@0.2.0-alpha.643
  - @brains/plugins@0.2.0-alpha.643

## 0.2.0-alpha.642

### Patch Changes

- Updated dependencies [[`53da557`](https://github.com/rizom-ai/brains/commit/53da557991ad676545a4674600f0aca4c00fa1ba), [`fa7dd0e`](https://github.com/rizom-ai/brains/commit/fa7dd0e07df1d9d4fd74c8e9d9255220a5cfb628), [`2e10c13`](https://github.com/rizom-ai/brains/commit/2e10c1388c32a44d301dbf115dd169a4328b5acf), [`72403d7`](https://github.com/rizom-ai/brains/commit/72403d7d7ff7422f0a59db708955c267225ab7a3), [`386fc50`](https://github.com/rizom-ai/brains/commit/386fc505b04e29932e70cbda82171dacd915d494), [`821fdf7`](https://github.com/rizom-ai/brains/commit/821fdf7451ec6fb80ff3cd70d7164cd672aee288)]:
  - @brains/plugins@0.2.0-alpha.642
  - @brains/operator-view-react@0.2.0-alpha.642
  - @brains/contracts@0.2.0-alpha.642
  - @brains/utils@0.2.0-alpha.642

## 0.2.0-alpha.641

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.641
  - @brains/operator-view-react@0.2.0-alpha.641
  - @brains/utils@0.2.0-alpha.641
  - @brains/plugins@0.2.0-alpha.641

## 0.2.0-alpha.640

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.640
  - @brains/operator-view-react@0.2.0-alpha.640
  - @brains/utils@0.2.0-alpha.640
  - @brains/plugins@0.2.0-alpha.640

## 0.2.0-alpha.639

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.639
  - @brains/operator-view-react@0.2.0-alpha.639
  - @brains/utils@0.2.0-alpha.639
  - @brains/plugins@0.2.0-alpha.639

## 0.2.0-alpha.638

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.638
  - @brains/operator-view-react@0.2.0-alpha.638
  - @brains/utils@0.2.0-alpha.638
  - @brains/plugins@0.2.0-alpha.638

## 0.2.0-alpha.637

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.637
  - @brains/operator-view-react@0.2.0-alpha.637
  - @brains/utils@0.2.0-alpha.637
  - @brains/plugins@0.2.0-alpha.637

## 0.2.0-alpha.636

### Patch Changes

- Updated dependencies [[`11b7280`](https://github.com/rizom-ai/brains/commit/11b72805aacd377e1ea1db3b36109c57c541eca5)]:
  - @brains/contracts@0.2.0-alpha.636
  - @brains/plugins@0.2.0-alpha.636
  - @brains/operator-view-react@0.2.0-alpha.636
  - @brains/utils@0.2.0-alpha.636

## 0.2.0-alpha.635

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.635
  - @brains/operator-view-react@0.2.0-alpha.635
  - @brains/utils@0.2.0-alpha.635
  - @brains/plugins@0.2.0-alpha.635

## 0.2.0-alpha.634

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.634
  - @brains/operator-view-react@0.2.0-alpha.634
  - @brains/utils@0.2.0-alpha.634
  - @brains/plugins@0.2.0-alpha.634

## 0.2.0-alpha.633

### Patch Changes

- Updated dependencies [[`a449334`](https://github.com/rizom-ai/brains/commit/a449334d9d2fd31f95a161444008e3ab5b959891)]:
  - @brains/contracts@0.2.0-alpha.633
  - @brains/utils@0.2.0-alpha.633
  - @brains/plugins@0.2.0-alpha.633
  - @brains/operator-view-react@0.2.0-alpha.633

## 0.2.0-alpha.632

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.632
  - @brains/operator-view-react@0.2.0-alpha.632
  - @brains/utils@0.2.0-alpha.632
  - @brains/plugins@0.2.0-alpha.632

## 0.2.0-alpha.631

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.631
  - @brains/operator-view-react@0.2.0-alpha.631
  - @brains/utils@0.2.0-alpha.631
  - @brains/plugins@0.2.0-alpha.631

## 0.2.0-alpha.630

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.630
  - @brains/operator-view-react@0.2.0-alpha.630
  - @brains/utils@0.2.0-alpha.630
  - @brains/plugins@0.2.0-alpha.630

## 0.2.0-alpha.629

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.629
  - @brains/operator-view-react@0.2.0-alpha.629
  - @brains/utils@0.2.0-alpha.629
  - @brains/plugins@0.2.0-alpha.629

## 0.2.0-alpha.628

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.628
  - @brains/operator-view-react@0.2.0-alpha.628
  - @brains/utils@0.2.0-alpha.628
  - @brains/plugins@0.2.0-alpha.628

## 0.2.0-alpha.627

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.627
  - @brains/operator-view-react@0.2.0-alpha.627
  - @brains/contracts@0.2.0-alpha.627
  - @brains/utils@0.2.0-alpha.627

## 0.2.0-alpha.626

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.626
  - @brains/operator-view-react@0.2.0-alpha.626
  - @brains/contracts@0.2.0-alpha.626
  - @brains/utils@0.2.0-alpha.626

## 0.2.0-alpha.625

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.625
  - @brains/operator-view-react@0.2.0-alpha.625
  - @brains/utils@0.2.0-alpha.625
  - @brains/plugins@0.2.0-alpha.625

## 0.2.0-alpha.624

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.624
  - @brains/operator-view-react@0.2.0-alpha.624
  - @brains/utils@0.2.0-alpha.624
  - @brains/plugins@0.2.0-alpha.624

## 0.2.0-alpha.623

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.623
  - @brains/operator-view-react@0.2.0-alpha.623
  - @brains/utils@0.2.0-alpha.623
  - @brains/plugins@0.2.0-alpha.623

## 0.2.0-alpha.622

### Patch Changes

- Updated dependencies [[`adb2416`](https://github.com/rizom-ai/brains/commit/adb241616ff6bcc28b92a00d9538c6a2668fb8ad)]:
  - @brains/plugins@0.2.0-alpha.622
  - @brains/operator-view-react@0.2.0-alpha.622
  - @brains/contracts@0.2.0-alpha.622
  - @brains/utils@0.2.0-alpha.622

## 0.2.0-alpha.621

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.621
  - @brains/operator-view-react@0.2.0-alpha.621
  - @brains/contracts@0.2.0-alpha.621
  - @brains/utils@0.2.0-alpha.621

## 0.2.0-alpha.620

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.620
  - @brains/operator-view-react@0.2.0-alpha.620
  - @brains/utils@0.2.0-alpha.620
  - @brains/plugins@0.2.0-alpha.620

## 0.2.0-alpha.619

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.619
  - @brains/operator-view-react@0.2.0-alpha.619
  - @brains/utils@0.2.0-alpha.619
  - @brains/plugins@0.2.0-alpha.619

## 0.2.0-alpha.618

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.618
  - @brains/operator-view-react@0.2.0-alpha.618
  - @brains/utils@0.2.0-alpha.618
  - @brains/plugins@0.2.0-alpha.618

## 0.2.0-alpha.617

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.617
  - @brains/operator-view-react@0.2.0-alpha.617
  - @brains/utils@0.2.0-alpha.617
  - @brains/plugins@0.2.0-alpha.617

## 0.2.0-alpha.616

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.616
  - @brains/operator-view-react@0.2.0-alpha.616
  - @brains/contracts@0.2.0-alpha.616
  - @brains/utils@0.2.0-alpha.616

## 0.2.0-alpha.615

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.615
  - @brains/operator-view-react@0.2.0-alpha.615
  - @brains/contracts@0.2.0-alpha.615
  - @brains/utils@0.2.0-alpha.615

## 0.2.0-alpha.614

### Patch Changes

- Updated dependencies [[`e32ef03`](https://github.com/rizom-ai/brains/commit/e32ef03b11da06ded05a1a039be2ad64dd715706)]:
  - @brains/plugins@0.2.0-alpha.614
  - @brains/operator-view-react@0.2.0-alpha.614
  - @brains/contracts@0.2.0-alpha.614
  - @brains/utils@0.2.0-alpha.614

## 0.2.0-alpha.613

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.613
  - @brains/operator-view-react@0.2.0-alpha.613
  - @brains/contracts@0.2.0-alpha.613
  - @brains/utils@0.2.0-alpha.613

## 0.2.0-alpha.612

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.612
  - @brains/operator-view-react@0.2.0-alpha.612
  - @brains/contracts@0.2.0-alpha.612
  - @brains/utils@0.2.0-alpha.612

## 0.2.0-alpha.611

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.611
  - @brains/operator-view-react@0.2.0-alpha.611
  - @brains/utils@0.2.0-alpha.611
  - @brains/plugins@0.2.0-alpha.611

## 0.2.0-alpha.610

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.610
  - @brains/operator-view-react@0.2.0-alpha.610
  - @brains/utils@0.2.0-alpha.610
  - @brains/plugins@0.2.0-alpha.610

## 0.2.0-alpha.609

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.609
  - @brains/operator-view-react@0.2.0-alpha.609
  - @brains/utils@0.2.0-alpha.609
  - @brains/plugins@0.2.0-alpha.609

## 0.2.0-alpha.608

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.608
  - @brains/operator-view-react@0.2.0-alpha.608
  - @brains/utils@0.2.0-alpha.608
  - @brains/plugins@0.2.0-alpha.608

## 0.2.0-alpha.607

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.607
  - @brains/operator-view-react@0.2.0-alpha.607
  - @brains/utils@0.2.0-alpha.607
  - @brains/plugins@0.2.0-alpha.607

## 0.2.0-alpha.606

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.606
  - @brains/operator-view-react@0.2.0-alpha.606
  - @brains/utils@0.2.0-alpha.606
  - @brains/plugins@0.2.0-alpha.606

## 0.2.0-alpha.605

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.605
  - @brains/operator-view-react@0.2.0-alpha.605
  - @brains/utils@0.2.0-alpha.605
  - @brains/plugins@0.2.0-alpha.605

## 0.2.0-alpha.604

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.604
  - @brains/operator-view-react@0.2.0-alpha.604
  - @brains/utils@0.2.0-alpha.604
  - @brains/plugins@0.2.0-alpha.604

## 0.2.0-alpha.603

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.603
  - @brains/operator-view-react@0.2.0-alpha.603
  - @brains/utils@0.2.0-alpha.603
  - @brains/plugins@0.2.0-alpha.603

## 0.2.0-alpha.602

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.602
  - @brains/operator-view-react@0.2.0-alpha.602
  - @brains/utils@0.2.0-alpha.602
  - @brains/plugins@0.2.0-alpha.602

## 0.2.0-alpha.601

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.601
  - @brains/operator-view-react@0.2.0-alpha.601
  - @brains/utils@0.2.0-alpha.601
  - @brains/plugins@0.2.0-alpha.601

## 0.2.0-alpha.600

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.600
  - @brains/operator-view-react@0.2.0-alpha.600
  - @brains/utils@0.2.0-alpha.600
  - @brains/plugins@0.2.0-alpha.600

## 0.2.0-alpha.599

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.599
  - @brains/operator-view-react@0.2.0-alpha.599
  - @brains/utils@0.2.0-alpha.599
  - @brains/plugins@0.2.0-alpha.599

## 0.2.0-alpha.598

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.598
  - @brains/operator-view-react@0.2.0-alpha.598
  - @brains/utils@0.2.0-alpha.598
  - @brains/plugins@0.2.0-alpha.598

## 0.2.0-alpha.597

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.597
  - @brains/operator-view-react@0.2.0-alpha.597
  - @brains/utils@0.2.0-alpha.597
  - @brains/plugins@0.2.0-alpha.597

## 0.2.0-alpha.596

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.596
  - @brains/operator-view-react@0.2.0-alpha.596
  - @brains/utils@0.2.0-alpha.596
  - @brains/plugins@0.2.0-alpha.596

## 0.2.0-alpha.595

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.595
  - @brains/operator-view-react@0.2.0-alpha.595
  - @brains/utils@0.2.0-alpha.595
  - @brains/plugins@0.2.0-alpha.595

## 0.2.0-alpha.594

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.594
  - @brains/operator-view-react@0.2.0-alpha.594
  - @brains/utils@0.2.0-alpha.594
  - @brains/plugins@0.2.0-alpha.594

## 0.2.0-alpha.593

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.593
  - @brains/operator-view-react@0.2.0-alpha.593
  - @brains/utils@0.2.0-alpha.593
  - @brains/plugins@0.2.0-alpha.593

## 0.2.0-alpha.592

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.592
  - @brains/operator-view-react@0.2.0-alpha.592
  - @brains/utils@0.2.0-alpha.592
  - @brains/plugins@0.2.0-alpha.592

## 0.2.0-alpha.591

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.591
  - @brains/operator-view-react@0.2.0-alpha.591
  - @brains/utils@0.2.0-alpha.591
  - @brains/plugins@0.2.0-alpha.591

## 0.2.0-alpha.590

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.590
  - @brains/operator-view-react@0.2.0-alpha.590
  - @brains/utils@0.2.0-alpha.590
  - @brains/plugins@0.2.0-alpha.590

## 0.2.0-alpha.589

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.589
  - @brains/operator-view-react@0.2.0-alpha.589
  - @brains/utils@0.2.0-alpha.589
  - @brains/plugins@0.2.0-alpha.589

## 0.2.0-alpha.588

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.588
  - @brains/operator-view-react@0.2.0-alpha.588
  - @brains/utils@0.2.0-alpha.588
  - @brains/plugins@0.2.0-alpha.588

## 0.2.0-alpha.587

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.587
  - @brains/operator-view-react@0.2.0-alpha.587
  - @brains/utils@0.2.0-alpha.587
  - @brains/plugins@0.2.0-alpha.587

## 0.2.0-alpha.586

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.586
  - @brains/operator-view-react@0.2.0-alpha.586
  - @brains/utils@0.2.0-alpha.586
  - @brains/plugins@0.2.0-alpha.586

## 0.2.0-alpha.585

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.585
  - @brains/operator-view-react@0.2.0-alpha.585
  - @brains/utils@0.2.0-alpha.585
  - @brains/plugins@0.2.0-alpha.585

## 0.2.0-alpha.584

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.584
  - @brains/operator-view-react@0.2.0-alpha.584
  - @brains/utils@0.2.0-alpha.584
  - @brains/plugins@0.2.0-alpha.584

## 0.2.0-alpha.583

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.583
  - @brains/operator-view-react@0.2.0-alpha.583
  - @brains/utils@0.2.0-alpha.583
  - @brains/plugins@0.2.0-alpha.583

## 0.2.0-alpha.582

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.582
  - @brains/operator-view-react@0.2.0-alpha.582
  - @brains/utils@0.2.0-alpha.582
  - @brains/plugins@0.2.0-alpha.582

## 0.2.0-alpha.581

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.581
  - @brains/operator-view-react@0.2.0-alpha.581
  - @brains/utils@0.2.0-alpha.581
  - @brains/plugins@0.2.0-alpha.581

## 0.2.0-alpha.580

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.580
  - @brains/operator-view-react@0.2.0-alpha.580
  - @brains/utils@0.2.0-alpha.580
  - @brains/plugins@0.2.0-alpha.580

## 0.2.0-alpha.579

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.579
  - @brains/operator-view-react@0.2.0-alpha.579
  - @brains/utils@0.2.0-alpha.579
  - @brains/plugins@0.2.0-alpha.579

## 0.2.0-alpha.578

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.578
  - @brains/operator-view-react@0.2.0-alpha.578
  - @brains/utils@0.2.0-alpha.578
  - @brains/plugins@0.2.0-alpha.578

## 0.2.0-alpha.577

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.577
  - @brains/operator-view-react@0.2.0-alpha.577
  - @brains/utils@0.2.0-alpha.577
  - @brains/plugins@0.2.0-alpha.577

## 0.2.0-alpha.576

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.576
  - @brains/operator-view-react@0.2.0-alpha.576
  - @brains/utils@0.2.0-alpha.576
  - @brains/plugins@0.2.0-alpha.576

## 0.2.0-alpha.575

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.575
  - @brains/operator-view-react@0.2.0-alpha.575
  - @brains/utils@0.2.0-alpha.575
  - @brains/plugins@0.2.0-alpha.575

## 0.2.0-alpha.574

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.574
  - @brains/operator-view-react@0.2.0-alpha.574
  - @brains/utils@0.2.0-alpha.574
  - @brains/plugins@0.2.0-alpha.574

## 0.2.0-alpha.573

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.573
  - @brains/operator-view-react@0.2.0-alpha.573
  - @brains/utils@0.2.0-alpha.573
  - @brains/plugins@0.2.0-alpha.573

## 0.2.0-alpha.572

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.572
  - @brains/operator-view-react@0.2.0-alpha.572
  - @brains/utils@0.2.0-alpha.572
  - @brains/plugins@0.2.0-alpha.572

## 0.2.0-alpha.571

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.571
  - @brains/operator-view-react@0.2.0-alpha.571
  - @brains/utils@0.2.0-alpha.571
  - @brains/plugins@0.2.0-alpha.571

## 0.2.0-alpha.570

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.570
  - @brains/operator-view-react@0.2.0-alpha.570
  - @brains/utils@0.2.0-alpha.570
  - @brains/plugins@0.2.0-alpha.570

## 0.2.0-alpha.569

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.569
  - @brains/operator-view-react@0.2.0-alpha.569
  - @brains/utils@0.2.0-alpha.569
  - @brains/plugins@0.2.0-alpha.569

## 0.2.0-alpha.568

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.568
  - @brains/operator-view-react@0.2.0-alpha.568
  - @brains/utils@0.2.0-alpha.568
  - @brains/plugins@0.2.0-alpha.568

## 0.2.0-alpha.567

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.567
  - @brains/operator-view-react@0.2.0-alpha.567
  - @brains/utils@0.2.0-alpha.567
  - @brains/plugins@0.2.0-alpha.567

## 0.2.0-alpha.566

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.566
  - @brains/operator-view-react@0.2.0-alpha.566
  - @brains/utils@0.2.0-alpha.566
  - @brains/plugins@0.2.0-alpha.566

## 0.2.0-alpha.565

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.565
  - @brains/operator-view-react@0.2.0-alpha.565
  - @brains/utils@0.2.0-alpha.565
  - @brains/plugins@0.2.0-alpha.565

## 0.2.0-alpha.564

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.564
  - @brains/operator-view-react@0.2.0-alpha.564
  - @brains/utils@0.2.0-alpha.564
  - @brains/plugins@0.2.0-alpha.564

## 0.2.0-alpha.563

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.563
  - @brains/operator-view-react@0.2.0-alpha.563
  - @brains/utils@0.2.0-alpha.563
  - @brains/plugins@0.2.0-alpha.563

## 0.2.0-alpha.562

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.562
  - @brains/operator-view-react@0.2.0-alpha.562
  - @brains/utils@0.2.0-alpha.562
  - @brains/plugins@0.2.0-alpha.562

## 0.2.0-alpha.561

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.561
  - @brains/operator-view-react@0.2.0-alpha.561
  - @brains/utils@0.2.0-alpha.561
  - @brains/plugins@0.2.0-alpha.561

## 0.2.0-alpha.560

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.560
  - @brains/operator-view-react@0.2.0-alpha.560
  - @brains/utils@0.2.0-alpha.560
  - @brains/plugins@0.2.0-alpha.560

## 0.2.0-alpha.559

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.559
  - @brains/operator-view-react@0.2.0-alpha.559
  - @brains/utils@0.2.0-alpha.559
  - @brains/plugins@0.2.0-alpha.559

## 0.2.0-alpha.558

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.558
  - @brains/operator-view-react@0.2.0-alpha.558
  - @brains/utils@0.2.0-alpha.558
  - @brains/plugins@0.2.0-alpha.558

## 0.2.0-alpha.557

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.557
  - @brains/operator-view-react@0.2.0-alpha.557
  - @brains/utils@0.2.0-alpha.557
  - @brains/plugins@0.2.0-alpha.557

## 0.2.0-alpha.556

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.556
  - @brains/operator-view-react@0.2.0-alpha.556
  - @brains/utils@0.2.0-alpha.556
  - @brains/plugins@0.2.0-alpha.556

## 0.2.0-alpha.555

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.555
  - @brains/operator-view-react@0.2.0-alpha.555
  - @brains/utils@0.2.0-alpha.555
  - @brains/plugins@0.2.0-alpha.555

## 0.2.0-alpha.554

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.554
  - @brains/operator-view-react@0.2.0-alpha.554
  - @brains/utils@0.2.0-alpha.554
  - @brains/plugins@0.2.0-alpha.554

## 0.2.0-alpha.553

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.553
  - @brains/operator-view-react@0.2.0-alpha.553
  - @brains/utils@0.2.0-alpha.553
  - @brains/plugins@0.2.0-alpha.553

## 0.2.0-alpha.552

### Patch Changes

- Updated dependencies [[`fc9c13a`](https://github.com/rizom-ai/brains/commit/fc9c13abe1c72c6c132c0e3c95ffe745f4930333)]:
  - @brains/utils@0.2.0-alpha.552
  - @brains/contracts@0.2.0-alpha.552
  - @brains/operator-view-react@0.2.0-alpha.552
  - @brains/plugins@0.2.0-alpha.552

## 0.2.0-alpha.551

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.551
  - @brains/operator-view-react@0.2.0-alpha.551
  - @brains/utils@0.2.0-alpha.551
  - @brains/plugins@0.2.0-alpha.551

## 0.2.0-alpha.550

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.550
  - @brains/operator-view-react@0.2.0-alpha.550
  - @brains/utils@0.2.0-alpha.550
  - @brains/plugins@0.2.0-alpha.550

## 0.2.0-alpha.549

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.549
  - @brains/operator-view-react@0.2.0-alpha.549
  - @brains/utils@0.2.0-alpha.549
  - @brains/plugins@0.2.0-alpha.549

## 0.2.0-alpha.548

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.548
  - @brains/operator-view-react@0.2.0-alpha.548
  - @brains/utils@0.2.0-alpha.548
  - @brains/plugins@0.2.0-alpha.548

## 0.2.0-alpha.547

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.547
  - @brains/operator-view-react@0.2.0-alpha.547
  - @brains/utils@0.2.0-alpha.547
  - @brains/plugins@0.2.0-alpha.547

## 0.2.0-alpha.546

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.546
  - @brains/operator-view-react@0.2.0-alpha.546
  - @brains/utils@0.2.0-alpha.546
  - @brains/plugins@0.2.0-alpha.546

## 0.2.0-alpha.545

### Patch Changes

- Updated dependencies []:
  - @brains/operator-view-react@0.2.0-alpha.545
  - @brains/contracts@0.2.0-alpha.545
  - @brains/utils@0.2.0-alpha.545
  - @brains/plugins@0.2.0-alpha.545

## 0.2.0-alpha.544

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.544
  - @brains/operator-view-react@0.2.0-alpha.544
  - @brains/utils@0.2.0-alpha.544
  - @brains/plugins@0.2.0-alpha.544

## 0.2.0-alpha.543

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.543
  - @brains/operator-view-react@0.2.0-alpha.543
  - @brains/utils@0.2.0-alpha.543
  - @brains/plugins@0.2.0-alpha.543

## 0.2.0-alpha.542

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.542
  - @brains/operator-view-react@0.2.0-alpha.542
  - @brains/utils@0.2.0-alpha.542
  - @brains/plugins@0.2.0-alpha.542

## 0.2.0-alpha.541

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.541
  - @brains/operator-view-react@0.2.0-alpha.541
  - @brains/utils@0.2.0-alpha.541
  - @brains/plugins@0.2.0-alpha.541

## 0.2.0-alpha.540

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.540
  - @brains/operator-view-react@0.2.0-alpha.540
  - @brains/utils@0.2.0-alpha.540
  - @brains/plugins@0.2.0-alpha.540

## 0.2.0-alpha.539

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.539
  - @brains/operator-view-react@0.2.0-alpha.539
  - @brains/utils@0.2.0-alpha.539
  - @brains/plugins@0.2.0-alpha.539

## 0.2.0-alpha.538

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.538
  - @brains/operator-view-react@0.2.0-alpha.538
  - @brains/utils@0.2.0-alpha.538
  - @brains/plugins@0.2.0-alpha.538

## 0.2.0-alpha.537

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.537
  - @brains/operator-view-react@0.2.0-alpha.537
  - @brains/utils@0.2.0-alpha.537
  - @brains/plugins@0.2.0-alpha.537

## 0.2.0-alpha.536

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.536
  - @brains/operator-view-react@0.2.0-alpha.536
  - @brains/utils@0.2.0-alpha.536
  - @brains/plugins@0.2.0-alpha.536

## 0.2.0-alpha.535

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.535
  - @brains/operator-view-react@0.2.0-alpha.535
  - @brains/utils@0.2.0-alpha.535
  - @brains/plugins@0.2.0-alpha.535

## 0.2.0-alpha.534

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.534
  - @brains/operator-view-react@0.2.0-alpha.534
  - @brains/utils@0.2.0-alpha.534
  - @brains/plugins@0.2.0-alpha.534

## 0.2.0-alpha.533

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.533
  - @brains/operator-view-react@0.2.0-alpha.533
  - @brains/utils@0.2.0-alpha.533
  - @brains/plugins@0.2.0-alpha.533

## 0.2.0-alpha.532

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.532
  - @brains/operator-view-react@0.2.0-alpha.532
  - @brains/utils@0.2.0-alpha.532
  - @brains/plugins@0.2.0-alpha.532

## 0.2.0-alpha.531

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.531
  - @brains/operator-view-react@0.2.0-alpha.531
  - @brains/utils@0.2.0-alpha.531
  - @brains/plugins@0.2.0-alpha.531

## 0.2.0-alpha.530

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.530
  - @brains/operator-view-react@0.2.0-alpha.530
  - @brains/utils@0.2.0-alpha.530
  - @brains/plugins@0.2.0-alpha.530

## 0.2.0-alpha.529

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.529
  - @brains/operator-view-react@0.2.0-alpha.529
  - @brains/utils@0.2.0-alpha.529
  - @brains/plugins@0.2.0-alpha.529

## 0.2.0-alpha.528

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.528
  - @brains/operator-view-react@0.2.0-alpha.528
  - @brains/utils@0.2.0-alpha.528
  - @brains/plugins@0.2.0-alpha.528

## 0.2.0-alpha.527

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.527
  - @brains/operator-view-react@0.2.0-alpha.527
  - @brains/utils@0.2.0-alpha.527
  - @brains/plugins@0.2.0-alpha.527

## 0.2.0-alpha.526

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.526
  - @brains/operator-view-react@0.2.0-alpha.526
  - @brains/utils@0.2.0-alpha.526
  - @brains/plugins@0.2.0-alpha.526

## 0.2.0-alpha.525

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.525
  - @brains/operator-view-react@0.2.0-alpha.525
  - @brains/utils@0.2.0-alpha.525
  - @brains/plugins@0.2.0-alpha.525

## 0.2.0-alpha.524

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.524
  - @brains/operator-view-react@0.2.0-alpha.524
  - @brains/utils@0.2.0-alpha.524
  - @brains/plugins@0.2.0-alpha.524

## 0.2.0-alpha.523

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.523
  - @brains/operator-view-react@0.2.0-alpha.523
  - @brains/utils@0.2.0-alpha.523
  - @brains/plugins@0.2.0-alpha.523

## 0.2.0-alpha.522

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.522
  - @brains/operator-view-react@0.2.0-alpha.522
  - @brains/utils@0.2.0-alpha.522
  - @brains/plugins@0.2.0-alpha.522

## 0.2.0-alpha.521

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.521
  - @brains/operator-view-react@0.2.0-alpha.521
  - @brains/utils@0.2.0-alpha.521
  - @brains/plugins@0.2.0-alpha.521

## 0.2.0-alpha.520

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.520
  - @brains/operator-view-react@0.2.0-alpha.520
  - @brains/utils@0.2.0-alpha.520
  - @brains/plugins@0.2.0-alpha.520

## 0.2.0-alpha.519

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.519
  - @brains/operator-view-react@0.2.0-alpha.519
  - @brains/utils@0.2.0-alpha.519
  - @brains/plugins@0.2.0-alpha.519

## 0.2.0-alpha.518

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.518
  - @brains/operator-view-react@0.2.0-alpha.518
  - @brains/utils@0.2.0-alpha.518
  - @brains/plugins@0.2.0-alpha.518

## 0.2.0-alpha.517

### Patch Changes

- Updated dependencies [[`3e65a69`](https://github.com/rizom-ai/brains/commit/3e65a693af743469a11a12e493f8ee5e3f8092fb)]:
  - @brains/contracts@0.2.0-alpha.517
  - @brains/plugins@0.2.0-alpha.517
  - @brains/operator-view-react@0.2.0-alpha.517
  - @brains/utils@0.2.0-alpha.517

## 0.2.0-alpha.516

### Patch Changes

- Updated dependencies [[`6d8e2c8`](https://github.com/rizom-ai/brains/commit/6d8e2c8aebd9a3012c9ba5a2cc8b3e360927788a)]:
  - @brains/plugins@0.2.0-alpha.516
  - @brains/operator-view-react@0.2.0-alpha.516
  - @brains/contracts@0.2.0-alpha.516
  - @brains/utils@0.2.0-alpha.516

## 0.2.0-alpha.515

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.515
  - @brains/operator-view-react@0.2.0-alpha.515
  - @brains/utils@0.2.0-alpha.515
  - @brains/plugins@0.2.0-alpha.515

## 0.2.0-alpha.514

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.514
  - @brains/operator-view-react@0.2.0-alpha.514
  - @brains/utils@0.2.0-alpha.514
  - @brains/plugins@0.2.0-alpha.514

## 0.2.0-alpha.513

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.513
  - @brains/operator-view-react@0.2.0-alpha.513
  - @brains/utils@0.2.0-alpha.513
  - @brains/plugins@0.2.0-alpha.513

## 0.2.0-alpha.512

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.512
  - @brains/operator-view-react@0.2.0-alpha.512
  - @brains/utils@0.2.0-alpha.512
  - @brains/plugins@0.2.0-alpha.512

## 0.2.0-alpha.511

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.511
  - @brains/operator-view-react@0.2.0-alpha.511
  - @brains/contracts@0.2.0-alpha.511
  - @brains/utils@0.2.0-alpha.511

## 0.2.0-alpha.510

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.510
  - @brains/operator-view-react@0.2.0-alpha.510
  - @brains/utils@0.2.0-alpha.510
  - @brains/plugins@0.2.0-alpha.510

## 0.2.0-alpha.509

### Patch Changes

- [#570](https://github.com/rizom-ai/brains/pull/570) [`010d171`](https://github.com/rizom-ai/brains/commit/010d1713adba894a2151af948016a2073f0cc72c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Raise compatible security-update minimums for the MCP client/server, Hono, PDF.js, JS-YAML, HTML sanitization, mail parsing and PostCSS. Refresh compatible vulnerable transitive dependencies, including nested JS-YAML, Seroval, Axios, Undici, DOMPurify, Mermaid, shell-quote and brace-expansion, without changing AI/Chat SDK versions, Effect pins or database dependencies.

  Migrate the Git broker to simple-git 4.0.2's named export and patched argument parser. Preserve broker ownership, managed hook disabling and credential handling without enabling additional unsafe operations. Add controls for configuration includes, trailer commands, abbreviated executable options and explicitly supplied VISUAL editors.

  This is not a clean-security-audit claim. Remaining advisories without compatible updates are not resolved by this patch.

- Updated dependencies [[`010d171`](https://github.com/rizom-ai/brains/commit/010d1713adba894a2151af948016a2073f0cc72c)]:
  - @brains/utils@0.2.0-alpha.509
  - @brains/plugins@0.2.0-alpha.509
  - @brains/contracts@0.2.0-alpha.509
  - @brains/operator-view-react@0.2.0-alpha.509

## 0.2.0-alpha.508

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.508
  - @brains/operator-view-react@0.2.0-alpha.508
  - @brains/utils@0.2.0-alpha.508
  - @brains/plugins@0.2.0-alpha.508

## 0.2.0-alpha.507

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.507
  - @brains/operator-view-react@0.2.0-alpha.507
  - @brains/utils@0.2.0-alpha.507
  - @brains/plugins@0.2.0-alpha.507

## 0.2.0-alpha.506

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.506
  - @brains/operator-view-react@0.2.0-alpha.506
  - @brains/utils@0.2.0-alpha.506
  - @brains/plugins@0.2.0-alpha.506

## 0.2.0-alpha.505

### Patch Changes

- Updated dependencies [[`44addbc`](https://github.com/rizom-ai/brains/commit/44addbc8095c8be96762f7eabeadd291c00a253b)]:
  - @brains/contracts@0.2.0-alpha.505
  - @brains/plugins@0.2.0-alpha.505
  - @brains/operator-view-react@0.2.0-alpha.505
  - @brains/utils@0.2.0-alpha.505

## 0.2.0-alpha.504

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.504
  - @brains/operator-view-react@0.2.0-alpha.504
  - @brains/utils@0.2.0-alpha.504
  - @brains/plugins@0.2.0-alpha.504

## 0.2.0-alpha.503

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.503
  - @brains/operator-view-react@0.2.0-alpha.503
  - @brains/utils@0.2.0-alpha.503
  - @brains/plugins@0.2.0-alpha.503

## 0.2.0-alpha.502

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.502
  - @brains/operator-view-react@0.2.0-alpha.502
  - @brains/utils@0.2.0-alpha.502
  - @brains/plugins@0.2.0-alpha.502

## 0.2.0-alpha.501

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.501
  - @brains/operator-view-react@0.2.0-alpha.501
  - @brains/contracts@0.2.0-alpha.501
  - @brains/utils@0.2.0-alpha.501

## 0.2.0-alpha.500

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.500
  - @brains/operator-view-react@0.2.0-alpha.500
  - @brains/contracts@0.2.0-alpha.500
  - @brains/utils@0.2.0-alpha.500

## 0.2.0-alpha.499

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.499
  - @brains/operator-view-react@0.2.0-alpha.499
  - @brains/utils@0.2.0-alpha.499
  - @brains/plugins@0.2.0-alpha.499

## 0.2.0-alpha.498

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.498
  - @brains/operator-view-react@0.2.0-alpha.498
  - @brains/utils@0.2.0-alpha.498
  - @brains/plugins@0.2.0-alpha.498

## 0.2.0-alpha.497

### Patch Changes

- Updated dependencies [[`769c063`](https://github.com/rizom-ai/brains/commit/769c063b4f2fa550a6f63548df8bbfe8e98630f5)]:
  - @brains/plugins@0.2.0-alpha.497
  - @brains/operator-view-react@0.2.0-alpha.497
  - @brains/contracts@0.2.0-alpha.497
  - @brains/utils@0.2.0-alpha.497

## 0.2.0-alpha.496

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.496
  - @brains/operator-view-react@0.2.0-alpha.496
  - @brains/utils@0.2.0-alpha.496
  - @brains/plugins@0.2.0-alpha.496

## 0.2.0-alpha.495

### Patch Changes

- Updated dependencies [[`a3f4b3d`](https://github.com/rizom-ai/brains/commit/a3f4b3de998dd79d4dc58f0c4bc3956960c42892), [`7d956d4`](https://github.com/rizom-ai/brains/commit/7d956d4310615b3b04d005ff11281e897731efde)]:
  - @brains/utils@0.2.0-alpha.495
  - @brains/contracts@0.2.0-alpha.495
  - @brains/operator-view-react@0.2.0-alpha.495
  - @brains/plugins@0.2.0-alpha.495

## 0.2.0-alpha.494

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.494
  - @brains/operator-view-react@0.2.0-alpha.494
  - @brains/utils@0.2.0-alpha.494
  - @brains/plugins@0.2.0-alpha.494

## 0.2.0-alpha.493

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.493
  - @brains/operator-view-react@0.2.0-alpha.493
  - @brains/contracts@0.2.0-alpha.493
  - @brains/utils@0.2.0-alpha.493

## 0.2.0-alpha.492

### Patch Changes

- Updated dependencies [[`f3d28c7`](https://github.com/rizom-ai/brains/commit/f3d28c7e7a42182edef83b05780b16c4713e7b3a)]:
  - @brains/contracts@0.2.0-alpha.492
  - @brains/plugins@0.2.0-alpha.492
  - @brains/operator-view-react@0.2.0-alpha.492
  - @brains/utils@0.2.0-alpha.492

## 0.2.0-alpha.491

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.491
  - @brains/operator-view-react@0.2.0-alpha.491
  - @brains/utils@0.2.0-alpha.491
  - @brains/plugins@0.2.0-alpha.491

## 0.2.0-alpha.490

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.490
  - @brains/operator-view-react@0.2.0-alpha.490
  - @brains/utils@0.2.0-alpha.490
  - @brains/plugins@0.2.0-alpha.490

## 0.2.0-alpha.489

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.489
  - @brains/operator-view-react@0.2.0-alpha.489
  - @brains/utils@0.2.0-alpha.489
  - @brains/plugins@0.2.0-alpha.489

## 0.2.0-alpha.488

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.488
  - @brains/operator-view-react@0.2.0-alpha.488
  - @brains/utils@0.2.0-alpha.488
  - @brains/plugins@0.2.0-alpha.488

## 0.2.0-alpha.487

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.487
  - @brains/operator-view-react@0.2.0-alpha.487
  - @brains/utils@0.2.0-alpha.487
  - @brains/plugins@0.2.0-alpha.487

## 0.2.0-alpha.486

### Patch Changes

- Updated dependencies [[`284bc37`](https://github.com/rizom-ai/brains/commit/284bc3738665e4e452fabb6af41d161292cd8a76), [`f513b77`](https://github.com/rizom-ai/brains/commit/f513b779dfcbba13ff48bec3f0ba373855f030e3)]:
  - @brains/contracts@0.2.0-alpha.486
  - @brains/plugins@0.2.0-alpha.486
  - @brains/operator-view-react@0.2.0-alpha.486
  - @brains/utils@0.2.0-alpha.486

## 0.2.0-alpha.485

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.485
  - @brains/operator-view-react@0.2.0-alpha.485
  - @brains/utils@0.2.0-alpha.485
  - @brains/plugins@0.2.0-alpha.485

## 0.2.0-alpha.484

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.484
  - @brains/operator-view-react@0.2.0-alpha.484
  - @brains/utils@0.2.0-alpha.484
  - @brains/plugins@0.2.0-alpha.484

## 0.2.0-alpha.483

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.483
  - @brains/operator-view-react@0.2.0-alpha.483
  - @brains/utils@0.2.0-alpha.483
  - @brains/plugins@0.2.0-alpha.483

## 0.2.0-alpha.482

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.482
  - @brains/operator-view-react@0.2.0-alpha.482
  - @brains/utils@0.2.0-alpha.482
  - @brains/plugins@0.2.0-alpha.482

## 0.2.0-alpha.481

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.481
  - @brains/operator-view-react@0.2.0-alpha.481
  - @brains/contracts@0.2.0-alpha.481
  - @brains/utils@0.2.0-alpha.481

## 0.2.0-alpha.480

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.480
  - @brains/operator-view-react@0.2.0-alpha.480
  - @brains/contracts@0.2.0-alpha.480
  - @brains/utils@0.2.0-alpha.480

## 0.2.0-alpha.479

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.479
  - @brains/operator-view-react@0.2.0-alpha.479
  - @brains/contracts@0.2.0-alpha.479
  - @brains/utils@0.2.0-alpha.479

## 0.2.0-alpha.478

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.478
  - @brains/operator-view-react@0.2.0-alpha.478
  - @brains/utils@0.2.0-alpha.478
  - @brains/plugins@0.2.0-alpha.478

## 0.2.0-alpha.477

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.477
  - @brains/operator-view-react@0.2.0-alpha.477
  - @brains/contracts@0.2.0-alpha.477
  - @brains/utils@0.2.0-alpha.477

## 0.2.0-alpha.476

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.476
  - @brains/operator-view-react@0.2.0-alpha.476
  - @brains/utils@0.2.0-alpha.476
  - @brains/plugins@0.2.0-alpha.476

## 0.2.0-alpha.475

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.475
  - @brains/operator-view-react@0.2.0-alpha.475
  - @brains/utils@0.2.0-alpha.475
  - @brains/plugins@0.2.0-alpha.475

## 0.2.0-alpha.474

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.474
  - @brains/operator-view-react@0.2.0-alpha.474
  - @brains/utils@0.2.0-alpha.474
  - @brains/plugins@0.2.0-alpha.474

## 0.2.0-alpha.473

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.473
  - @brains/operator-view-react@0.2.0-alpha.473
  - @brains/utils@0.2.0-alpha.473
  - @brains/plugins@0.2.0-alpha.473

## 0.2.0-alpha.472

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.472
  - @brains/operator-view-react@0.2.0-alpha.472
  - @brains/utils@0.2.0-alpha.472
  - @brains/plugins@0.2.0-alpha.472

## 0.2.0-alpha.471

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.471
  - @brains/operator-view-react@0.2.0-alpha.471
  - @brains/utils@0.2.0-alpha.471
  - @brains/plugins@0.2.0-alpha.471

## 0.2.0-alpha.470

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.470
  - @brains/operator-view-react@0.2.0-alpha.470
  - @brains/utils@0.2.0-alpha.470
  - @brains/plugins@0.2.0-alpha.470

## 0.2.0-alpha.469

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.469
  - @brains/operator-view-react@0.2.0-alpha.469
  - @brains/utils@0.2.0-alpha.469
  - @brains/plugins@0.2.0-alpha.469

## 0.2.0-alpha.468

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.468
  - @brains/operator-view-react@0.2.0-alpha.468
  - @brains/utils@0.2.0-alpha.468
  - @brains/plugins@0.2.0-alpha.468

## 0.2.0-alpha.467

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.467
  - @brains/operator-view-react@0.2.0-alpha.467
  - @brains/utils@0.2.0-alpha.467
  - @brains/plugins@0.2.0-alpha.467

## 0.2.0-alpha.466

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.466
  - @brains/operator-view-react@0.2.0-alpha.466
  - @brains/utils@0.2.0-alpha.466
  - @brains/plugins@0.2.0-alpha.466

## 0.2.0-alpha.465

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.465
  - @brains/operator-view-react@0.2.0-alpha.465
  - @brains/utils@0.2.0-alpha.465
  - @brains/plugins@0.2.0-alpha.465

## 0.2.0-alpha.464

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.464
  - @brains/operator-view-react@0.2.0-alpha.464
  - @brains/utils@0.2.0-alpha.464
  - @brains/plugins@0.2.0-alpha.464

## 0.2.0-alpha.463

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.463
  - @brains/operator-view-react@0.2.0-alpha.463
  - @brains/utils@0.2.0-alpha.463
  - @brains/plugins@0.2.0-alpha.463

## 0.2.0-alpha.462

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.462
  - @brains/operator-view-react@0.2.0-alpha.462
  - @brains/utils@0.2.0-alpha.462
  - @brains/plugins@0.2.0-alpha.462

## 0.2.0-alpha.461

### Patch Changes

- Updated dependencies [[`a294aa5`](https://github.com/rizom-ai/brains/commit/a294aa5756acd7a44d55971e30c62becf15708e0)]:
  - @brains/plugins@0.2.0-alpha.461
  - @brains/utils@0.2.0-alpha.461
  - @brains/operator-view-react@0.2.0-alpha.461
  - @brains/contracts@0.2.0-alpha.461

## 0.2.0-alpha.460

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.460
  - @brains/operator-view-react@0.2.0-alpha.460
  - @brains/utils@0.2.0-alpha.460
  - @brains/plugins@0.2.0-alpha.460

## 0.2.0-alpha.459

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.459
  - @brains/operator-view-react@0.2.0-alpha.459
  - @brains/utils@0.2.0-alpha.459
  - @brains/plugins@0.2.0-alpha.459

## 0.2.0-alpha.458

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.458
  - @brains/operator-view-react@0.2.0-alpha.458
  - @brains/utils@0.2.0-alpha.458
  - @brains/plugins@0.2.0-alpha.458

## 0.2.0-alpha.457

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.457
  - @brains/operator-view-react@0.2.0-alpha.457
  - @brains/utils@0.2.0-alpha.457
  - @brains/plugins@0.2.0-alpha.457

## 0.2.0-alpha.456

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.456
  - @brains/operator-view-react@0.2.0-alpha.456
  - @brains/utils@0.2.0-alpha.456
  - @brains/plugins@0.2.0-alpha.456

## 0.2.0-alpha.455

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.455
  - @brains/operator-view-react@0.2.0-alpha.455
  - @brains/utils@0.2.0-alpha.455
  - @brains/plugins@0.2.0-alpha.455

## 0.2.0-alpha.454

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.454
  - @brains/operator-view-react@0.2.0-alpha.454
  - @brains/utils@0.2.0-alpha.454
  - @brains/plugins@0.2.0-alpha.454

## 0.2.0-alpha.453

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.453
  - @brains/operator-view-react@0.2.0-alpha.453
  - @brains/utils@0.2.0-alpha.453
  - @brains/plugins@0.2.0-alpha.453

## 0.2.0-alpha.452

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.452
  - @brains/operator-view-react@0.2.0-alpha.452
  - @brains/utils@0.2.0-alpha.452
  - @brains/plugins@0.2.0-alpha.452

## 0.2.0-alpha.451

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.451
  - @brains/operator-view-react@0.2.0-alpha.451
  - @brains/utils@0.2.0-alpha.451
  - @brains/plugins@0.2.0-alpha.451

## 0.2.0-alpha.450

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.450
  - @brains/operator-view-react@0.2.0-alpha.450
  - @brains/utils@0.2.0-alpha.450
  - @brains/plugins@0.2.0-alpha.450

## 0.2.0-alpha.449

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.449
  - @brains/operator-view-react@0.2.0-alpha.449
  - @brains/utils@0.2.0-alpha.449
  - @brains/plugins@0.2.0-alpha.449

## 0.2.0-alpha.448

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.448
  - @brains/operator-view-react@0.2.0-alpha.448
  - @brains/utils@0.2.0-alpha.448
  - @brains/plugins@0.2.0-alpha.448

## 0.2.0-alpha.447

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.447
  - @brains/operator-view-react@0.2.0-alpha.447
  - @brains/utils@0.2.0-alpha.447
  - @brains/plugins@0.2.0-alpha.447

## 0.2.0-alpha.446

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.446
  - @brains/operator-view-react@0.2.0-alpha.446
  - @brains/utils@0.2.0-alpha.446
  - @brains/plugins@0.2.0-alpha.446

## 0.2.0-alpha.445

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.445
  - @brains/operator-view-react@0.2.0-alpha.445
  - @brains/utils@0.2.0-alpha.445
  - @brains/plugins@0.2.0-alpha.445

## 0.2.0-alpha.444

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.444
  - @brains/operator-view-react@0.2.0-alpha.444
  - @brains/utils@0.2.0-alpha.444
  - @brains/plugins@0.2.0-alpha.444

## 0.2.0-alpha.443

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.443
  - @brains/operator-view-react@0.2.0-alpha.443
  - @brains/utils@0.2.0-alpha.443
  - @brains/plugins@0.2.0-alpha.443

## 0.2.0-alpha.442

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.442
  - @brains/operator-view-react@0.2.0-alpha.442
  - @brains/utils@0.2.0-alpha.442
  - @brains/plugins@0.2.0-alpha.442

## 0.2.0-alpha.441

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.441
  - @brains/operator-view-react@0.2.0-alpha.441
  - @brains/utils@0.2.0-alpha.441
  - @brains/plugins@0.2.0-alpha.441

## 0.2.0-alpha.440

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.440
  - @brains/operator-view-react@0.2.0-alpha.440
  - @brains/utils@0.2.0-alpha.440
  - @brains/plugins@0.2.0-alpha.440

## 0.2.0-alpha.439

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.439
  - @brains/operator-view-react@0.2.0-alpha.439
  - @brains/utils@0.2.0-alpha.439
  - @brains/plugins@0.2.0-alpha.439

## 0.2.0-alpha.438

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.438
  - @brains/operator-view-react@0.2.0-alpha.438
  - @brains/utils@0.2.0-alpha.438
  - @brains/plugins@0.2.0-alpha.438

## 0.2.0-alpha.437

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.437
  - @brains/operator-view-react@0.2.0-alpha.437
  - @brains/utils@0.2.0-alpha.437
  - @brains/plugins@0.2.0-alpha.437

## 0.2.0-alpha.436

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.436
  - @brains/operator-view-react@0.2.0-alpha.436
  - @brains/utils@0.2.0-alpha.436
  - @brains/plugins@0.2.0-alpha.436

## 0.2.0-alpha.435

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.435
  - @brains/operator-view-react@0.2.0-alpha.435
  - @brains/utils@0.2.0-alpha.435
  - @brains/plugins@0.2.0-alpha.435

## 0.2.0-alpha.434

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.434
  - @brains/operator-view-react@0.2.0-alpha.434
  - @brains/utils@0.2.0-alpha.434
  - @brains/plugins@0.2.0-alpha.434

## 0.2.0-alpha.433

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.433
  - @brains/operator-view-react@0.2.0-alpha.433
  - @brains/utils@0.2.0-alpha.433
  - @brains/plugins@0.2.0-alpha.433

## 0.2.0-alpha.432

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.432
  - @brains/operator-view-react@0.2.0-alpha.432
  - @brains/utils@0.2.0-alpha.432
  - @brains/plugins@0.2.0-alpha.432

## 0.2.0-alpha.431

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.431
  - @brains/operator-view-react@0.2.0-alpha.431
  - @brains/utils@0.2.0-alpha.431
  - @brains/plugins@0.2.0-alpha.431

## 0.2.0-alpha.430

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.430
  - @brains/operator-view-react@0.2.0-alpha.430
  - @brains/utils@0.2.0-alpha.430
  - @brains/plugins@0.2.0-alpha.430

## 0.2.0-alpha.429

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.429
  - @brains/operator-view-react@0.2.0-alpha.429
  - @brains/utils@0.2.0-alpha.429
  - @brains/plugins@0.2.0-alpha.429

## 0.2.0-alpha.428

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.428
  - @brains/operator-view-react@0.2.0-alpha.428
  - @brains/utils@0.2.0-alpha.428
  - @brains/plugins@0.2.0-alpha.428

## 0.2.0-alpha.427

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.427
  - @brains/operator-view-react@0.2.0-alpha.427
  - @brains/utils@0.2.0-alpha.427
  - @brains/plugins@0.2.0-alpha.427

## 0.2.0-alpha.426

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.426
  - @brains/operator-view-react@0.2.0-alpha.426
  - @brains/utils@0.2.0-alpha.426
  - @brains/plugins@0.2.0-alpha.426

## 0.2.0-alpha.425

### Patch Changes

- Updated dependencies [[`125d96f`](https://github.com/rizom-ai/brains/commit/125d96f90cf388ab7e5eaef26d341c40bd4b0f1c), [`c55e0ea`](https://github.com/rizom-ai/brains/commit/c55e0ea460cf0c5a605b1adaf61061a910d8f4b2), [`6c9ccfb`](https://github.com/rizom-ai/brains/commit/6c9ccfbf70b0ae49cd038a0ebba41527b56ccf8f), [`89a70c1`](https://github.com/rizom-ai/brains/commit/89a70c1f048aa9d1ba9e895e837a4dfb6764ac5f)]:
  - @brains/plugins@0.2.0-alpha.425
  - @brains/utils@0.2.0-alpha.425
  - @brains/operator-view-react@0.2.0-alpha.425
  - @brains/contracts@0.2.0-alpha.425

## 0.2.0-alpha.424

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.424
  - @brains/operator-view-react@0.2.0-alpha.424
  - @brains/utils@0.2.0-alpha.424
  - @brains/plugins@0.2.0-alpha.424

## 0.2.0-alpha.423

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.423
  - @brains/operator-view-react@0.2.0-alpha.423
  - @brains/utils@0.2.0-alpha.423
  - @brains/plugins@0.2.0-alpha.423

## 0.2.0-alpha.422

### Patch Changes

- Updated dependencies [[`39cc6eb`](https://github.com/rizom-ai/brains/commit/39cc6eb4cde86fc1a2adb38c85d45fab6fe98319)]:
  - @brains/plugins@0.2.0-alpha.422
  - @brains/operator-view-react@0.2.0-alpha.422
  - @brains/contracts@0.2.0-alpha.422
  - @brains/utils@0.2.0-alpha.422

## 0.2.0-alpha.421

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.421
  - @brains/operator-view-react@0.2.0-alpha.421
  - @brains/utils@0.2.0-alpha.421
  - @brains/plugins@0.2.0-alpha.421

## 0.2.0-alpha.420

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.420
  - @brains/operator-view-react@0.2.0-alpha.420
  - @brains/utils@0.2.0-alpha.420
  - @brains/plugins@0.2.0-alpha.420

## 0.2.0-alpha.419

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.419
  - @brains/operator-view-react@0.2.0-alpha.419
  - @brains/utils@0.2.0-alpha.419
  - @brains/plugins@0.2.0-alpha.419

## 0.2.0-alpha.418

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.418
  - @brains/operator-view-react@0.2.0-alpha.418
  - @brains/utils@0.2.0-alpha.418
  - @brains/plugins@0.2.0-alpha.418

## 0.2.0-alpha.417

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.417
  - @brains/operator-view-react@0.2.0-alpha.417
  - @brains/utils@0.2.0-alpha.417
  - @brains/plugins@0.2.0-alpha.417

## 0.2.0-alpha.416

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.416
  - @brains/operator-view-react@0.2.0-alpha.416
  - @brains/utils@0.2.0-alpha.416
  - @brains/plugins@0.2.0-alpha.416

## 0.2.0-alpha.415

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.415
  - @brains/operator-view-react@0.2.0-alpha.415
  - @brains/utils@0.2.0-alpha.415
  - @brains/plugins@0.2.0-alpha.415

## 0.2.0-alpha.414

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.414
  - @brains/operator-view-react@0.2.0-alpha.414
  - @brains/utils@0.2.0-alpha.414
  - @brains/plugins@0.2.0-alpha.414

## 0.2.0-alpha.413

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.413
  - @brains/operator-view-react@0.2.0-alpha.413
  - @brains/utils@0.2.0-alpha.413
  - @brains/plugins@0.2.0-alpha.413

## 0.2.0-alpha.412

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.412
  - @brains/operator-view-react@0.2.0-alpha.412
  - @brains/utils@0.2.0-alpha.412
  - @brains/plugins@0.2.0-alpha.412

## 0.2.0-alpha.411

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.411
  - @brains/operator-view-react@0.2.0-alpha.411
  - @brains/utils@0.2.0-alpha.411
  - @brains/plugins@0.2.0-alpha.411

## 0.2.0-alpha.410

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.410
  - @brains/operator-view-react@0.2.0-alpha.410
  - @brains/utils@0.2.0-alpha.410
  - @brains/plugins@0.2.0-alpha.410

## 0.2.0-alpha.409

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.409
  - @brains/operator-view-react@0.2.0-alpha.409
  - @brains/utils@0.2.0-alpha.409
  - @brains/plugins@0.2.0-alpha.409

## 0.2.0-alpha.408

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.408
  - @brains/operator-view-react@0.2.0-alpha.408
  - @brains/utils@0.2.0-alpha.408
  - @brains/plugins@0.2.0-alpha.408

## 0.2.0-alpha.407

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.407
  - @brains/operator-view-react@0.2.0-alpha.407
  - @brains/utils@0.2.0-alpha.407
  - @brains/plugins@0.2.0-alpha.407

## 0.2.0-alpha.406

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.406
  - @brains/operator-view-react@0.2.0-alpha.406
  - @brains/utils@0.2.0-alpha.406
  - @brains/plugins@0.2.0-alpha.406

## 0.2.0-alpha.405

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.405
  - @brains/operator-view-react@0.2.0-alpha.405
  - @brains/contracts@0.2.0-alpha.405
  - @brains/utils@0.2.0-alpha.405

## 0.2.0-alpha.404

### Patch Changes

- Updated dependencies [[`18f2586`](https://github.com/rizom-ai/brains/commit/18f2586ba20a15400402d34d4289d6035c6f9e3b), [`18f2586`](https://github.com/rizom-ai/brains/commit/18f2586ba20a15400402d34d4289d6035c6f9e3b), [`18f2586`](https://github.com/rizom-ai/brains/commit/18f2586ba20a15400402d34d4289d6035c6f9e3b)]:
  - @brains/utils@0.2.0-alpha.404
  - @brains/contracts@0.2.0-alpha.404
  - @brains/plugins@0.2.0-alpha.404
  - @brains/operator-view-react@0.2.0-alpha.404

## 0.2.0-alpha.403

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.403
  - @brains/operator-view-react@0.2.0-alpha.403
  - @brains/utils@0.2.0-alpha.403
  - @brains/plugins@0.2.0-alpha.403

## 0.2.0-alpha.402

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.402
  - @brains/operator-view-react@0.2.0-alpha.402
  - @brains/utils@0.2.0-alpha.402
  - @brains/plugins@0.2.0-alpha.402

## 0.2.0-alpha.401

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.401
  - @brains/operator-view-react@0.2.0-alpha.401
  - @brains/utils@0.2.0-alpha.401
  - @brains/plugins@0.2.0-alpha.401

## 0.2.0-alpha.400

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.400
  - @brains/operator-view-react@0.2.0-alpha.400
  - @brains/contracts@0.2.0-alpha.400
  - @brains/utils@0.2.0-alpha.400

## 0.2.0-alpha.399

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.399
  - @brains/operator-view-react@0.2.0-alpha.399
  - @brains/contracts@0.2.0-alpha.399
  - @brains/utils@0.2.0-alpha.399

## 0.2.0-alpha.398

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.398
  - @brains/operator-view-react@0.2.0-alpha.398
  - @brains/utils@0.2.0-alpha.398
  - @brains/plugins@0.2.0-alpha.398

## 0.2.0-alpha.397

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.397
  - @brains/operator-view-react@0.2.0-alpha.397
  - @brains/contracts@0.2.0-alpha.397
  - @brains/utils@0.2.0-alpha.397

## 0.2.0-alpha.396

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.396
  - @brains/operator-view-react@0.2.0-alpha.396
  - @brains/utils@0.2.0-alpha.396
  - @brains/plugins@0.2.0-alpha.396

## 0.2.0-alpha.395

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.395
  - @brains/operator-view-react@0.2.0-alpha.395
  - @brains/contracts@0.2.0-alpha.395
  - @brains/utils@0.2.0-alpha.395

## 0.2.0-alpha.394

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.394
  - @brains/operator-view-react@0.2.0-alpha.394
  - @brains/utils@0.2.0-alpha.394
  - @brains/plugins@0.2.0-alpha.394

## 0.2.0-alpha.393

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.393
  - @brains/operator-view-react@0.2.0-alpha.393
  - @brains/contracts@0.2.0-alpha.393
  - @brains/utils@0.2.0-alpha.393

## 0.2.0-alpha.392

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.392
  - @brains/operator-view-react@0.2.0-alpha.392
  - @brains/contracts@0.2.0-alpha.392
  - @brains/utils@0.2.0-alpha.392

## 0.2.0-alpha.391

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.391
  - @brains/operator-view-react@0.2.0-alpha.391
  - @brains/utils@0.2.0-alpha.391
  - @brains/plugins@0.2.0-alpha.391

## 0.2.0-alpha.390

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.390
  - @brains/operator-view-react@0.2.0-alpha.390
  - @brains/utils@0.2.0-alpha.390
  - @brains/plugins@0.2.0-alpha.390

## 0.2.0-alpha.389

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.389
  - @brains/operator-view-react@0.2.0-alpha.389
  - @brains/utils@0.2.0-alpha.389
  - @brains/plugins@0.2.0-alpha.389

## 0.2.0-alpha.388

### Patch Changes

- Updated dependencies []:
  - @brains/plugins@0.2.0-alpha.388
  - @brains/contracts@0.2.0-alpha.388
  - @brains/operator-view-react@0.2.0-alpha.388
  - @brains/utils@0.2.0-alpha.388

## 0.2.0-alpha.387

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.387
  - @brains/operator-view-react@0.2.0-alpha.387
  - @brains/utils@0.2.0-alpha.387
  - @brains/plugins@0.2.0-alpha.387

## 0.2.0-alpha.386

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.386
  - @brains/operator-view-react@0.2.0-alpha.386
  - @brains/utils@0.2.0-alpha.386
  - @brains/plugins@0.2.0-alpha.386

## 0.2.0-alpha.385

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.385
  - @brains/operator-view-react@0.2.0-alpha.385
  - @brains/utils@0.2.0-alpha.385
  - @brains/plugins@0.2.0-alpha.385

## 0.2.0-alpha.384

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.384
  - @brains/operator-view-react@0.2.0-alpha.384
  - @brains/utils@0.2.0-alpha.384
  - @brains/plugins@0.2.0-alpha.384

## 0.2.0-alpha.383

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.383
  - @brains/operator-view-react@0.2.0-alpha.383
  - @brains/utils@0.2.0-alpha.383
  - @brains/plugins@0.2.0-alpha.383

## 0.2.0-alpha.382

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.382
  - @brains/operator-view-react@0.2.0-alpha.382
  - @brains/utils@0.2.0-alpha.382
  - @brains/plugins@0.2.0-alpha.382

## 0.2.0-alpha.381

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.381
  - @brains/operator-view-react@0.2.0-alpha.381
  - @brains/utils@0.2.0-alpha.381
  - @brains/plugins@0.2.0-alpha.381

## 0.2.0-alpha.380

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.380
  - @brains/operator-view-react@0.2.0-alpha.380
  - @brains/utils@0.2.0-alpha.380
  - @brains/plugins@0.2.0-alpha.380

## 0.2.0-alpha.379

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.379
  - @brains/operator-view-react@0.2.0-alpha.379
  - @brains/utils@0.2.0-alpha.379
  - @brains/plugins@0.2.0-alpha.379

## 0.2.0-alpha.378

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.378
  - @brains/operator-view-react@0.2.0-alpha.378
  - @brains/utils@0.2.0-alpha.378
  - @brains/plugins@0.2.0-alpha.378

## 0.2.0-alpha.377

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.377
  - @brains/operator-view-react@0.2.0-alpha.377
  - @brains/utils@0.2.0-alpha.377
  - @brains/plugins@0.2.0-alpha.377

## 0.2.0-alpha.376

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.376
  - @brains/operator-view-react@0.2.0-alpha.376
  - @brains/utils@0.2.0-alpha.376
  - @brains/plugins@0.2.0-alpha.376

## 0.2.0-alpha.375

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.375
  - @brains/operator-view-react@0.2.0-alpha.375
  - @brains/utils@0.2.0-alpha.375
  - @brains/plugins@0.2.0-alpha.375

## 0.2.0-alpha.374

### Patch Changes

- Updated dependencies []:
  - @brains/operator-view-react@0.2.0-alpha.374
  - @brains/contracts@0.2.0-alpha.374
  - @brains/utils@0.2.0-alpha.374
  - @brains/plugins@0.2.0-alpha.374

## 0.2.0-alpha.373

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.373
  - @brains/operator-view-react@0.2.0-alpha.373
  - @brains/utils@0.2.0-alpha.373
  - @brains/plugins@0.2.0-alpha.373

## 0.2.0-alpha.372

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.372
  - @brains/operator-view-react@0.2.0-alpha.372
  - @brains/utils@0.2.0-alpha.372
  - @brains/plugins@0.2.0-alpha.372

## 0.2.0-alpha.371

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.371
  - @brains/operator-view-react@0.2.0-alpha.371
  - @brains/utils@0.2.0-alpha.371
  - @brains/plugins@0.2.0-alpha.371

## 0.2.0-alpha.370

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.370
  - @brains/operator-view-react@0.2.0-alpha.370
  - @brains/utils@0.2.0-alpha.370
  - @brains/plugins@0.2.0-alpha.370

## 0.2.0-alpha.369

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.369
  - @brains/operator-view-react@0.2.0-alpha.369
  - @brains/utils@0.2.0-alpha.369
  - @brains/plugins@0.2.0-alpha.369

## 0.2.0-alpha.368

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.368
  - @brains/operator-view-react@0.2.0-alpha.368
  - @brains/utils@0.2.0-alpha.368
  - @brains/plugins@0.2.0-alpha.368

## 0.2.0-alpha.367

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.367
  - @brains/operator-view-react@0.2.0-alpha.367
  - @brains/utils@0.2.0-alpha.367
  - @brains/plugins@0.2.0-alpha.367

## 0.2.0-alpha.366

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.366
  - @brains/operator-view-react@0.2.0-alpha.366
  - @brains/utils@0.2.0-alpha.366
  - @brains/plugins@0.2.0-alpha.366

## 0.2.0-alpha.365

### Patch Changes

- [#239](https://github.com/rizom-ai/brains/pull/239) [`4dba750`](https://github.com/rizom-ai/brains/commit/4dba750e83322faa22aa608c32504c115ea15907) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Refine Studio workspaces using existing theme fonts and public block contracts. Use provider-owned compositions with shared StyleX cards, columns, record typography, facts, and notices. Add validated record presentation roles and collapsible supporting sections instead of workspace-specific rendering branches. Place Overview activity alongside attention, prioritize publishing failures and sync issues, remove redundant pipeline diagrams, and separate Site preview and production into explicit tabs while retaining permission checks and production confirmation.

  Compose Overview as an attention list and compact activity feed, with technical and system details available on demand. Separate the publishing queue from failures, give Account independent profile and security columns, and place Chat's session list and conversation beneath a consistent workspace heading. Preserve passkey protections, session actions, and browser navigation preferences. On phones, open Chat sessions in a shared dialog with focus restoration rather than a second navigation dock. Match the mockup's authored-message typography, wrapped session titles, bounded workspace measure, and human-readable activity timestamps without introducing typefaces.

  Remove Account's two handwritten stylesheets and its local style injection in favor of compiled StyleX. Group Content sync diagnostics by operation, preserving every recorded message, path, and timestamp; app hosts disclose long warnings on demand. Flatten repository facts without repeated totals or meters, retain commit debounce and exact commit identifiers, and show readable working-tree statuses with their original codes. Explicitly disclose partial changed-file lists and disable Sync now during active runs. Use the production provider for Content sync visual fixtures.

  Begin the shared renderer and Dashboard StyleX migration with reusable fact rows, notices, cards, columns, record copy, and text links. Keep host density independent of schema-declared editorial, attention, activity, and standard roles. Compile the shared runtime entry and static stylesheet before consumption, deliver its CSS through Studio assets and Dashboard's stylesheet, and remove the migrated fact and notice selectors. SSR uses precompiled classes without a DOM or runtime compiler.

  Replace native Chat's handwritten layout sheet with compiled StyleX. Preserve per-session drafts and attachments in mounted Studio memory, guard departures, and retain received text when stopping a stream. Adopt new conversation routes only after acceptance so rejected first messages remain reachable. Keep the composer inside its working room when the Working set disclosure opens. Align Account profile and security records with the shared typography, timestamps, and supporting disclosures.

  Give Site publication a shared featured card, separate current build failures from the published generation, and fold render history and bounded route references beneath it. Pair the current environment's open link with its build control in a shared card footer. Keep preview and production actions distinct, disable duplicate UI requests during active builds, and retain production confirmation and permissions. Disclose Publishing failure diagnostics and retries behind an attention summary; show destinations as descriptions and queue position/schedule as metadata. Use production Site and Publishing providers over seeded source records in visual fixtures, rather than handwritten view payloads.

  Replace Administration's People, Invitations, and Audit tables with shared record lists and query-backed inspection. Keep Account, person management, protection, and review links in the trailing record controls; fold external brains, access reference, and delivery capabilities. Preserve filtered/deep-linked records, pagination, invitation lifecycle controls, protected Anchor actions, and exact audit identifiers. Resolve audit subjects from recorded user references without exposing arbitrary event metadata. Use actual providers over disposable auth data in browser fixtures instead of hand-composed Administration payloads. Give comfortable supporting disclosures separated, touch-sized triggers while retaining compact Dashboard density.

  Refine Overview and Inbox against the separate screen studies. Group attention metadata and source links beneath the copy, keep supporting disclosures contiguous, and avoid repeating current failure diagnostics in the activity feed. Give Inbox a concise totals line with source availability, inline priority/time metadata, and source-owned text actions beside flexible record copy. Move its pagination below the collection, omit redundant single-page controls, and retain navigation out of emptied later pages. Compile shared filters and pagination with StyleX, remove their old renderer/Studio responsive CSS, and use production providers over seeded source inputs for visual fixtures.

  Migrate Dashboard's public header, masthead, and section navigation to shared compiled StyleX components and delete their handwritten CSS. Preserve guest/sign-in destinations, climate control, no-JavaScript anchors, keyboard/hash navigation, and count badges. Style selected tabs from ARIA state and provide 44px phone entry-link targets. Keep long identities bounded and verify production SSR without a DOM or StyleX loader. Move page framing, section panels/headings, and the colophon into shared compiled components, deleting their old CSS. Preserve no-JavaScript section headings and host-owned documentation/operator destinations; give footer links 44px phone targets. Compile StyleX only once, then embed its collected stylesheet into the compiled JavaScript instead of recompiling source in the embedding pass.

  Move Dashboard's public summary, map, system, and widget card frames and headings to shared compiled panels. Preserve standard, tight-phone, and edge-aligned insets, direct status accessories, source copy, and native content/navigation. Compile the responsive public card grid, delete replaced global card/header/grid CSS and map/system padding overrides, and remove the unused class-based `CardHeader` export from the private UI library. Preserve the registered proximity visualization's responsive query using the shared `operator-panel` container. Require the CSS embedding pass to emit the public `dist/index.js` entry so builds cannot silently leave stale executable code behind.

  Compile Dashboard overview paragraphs, status copy, empty states, and linked/unlinked summaries through shared panel-body components. Reuse shared totals with a responsive ledger presentation and remove the entire legacy overview stylesheet. Preserve source ordering, positive-count filtering, URL safety, cross-source deduplication, limits, and native destinations. Give public contact links 44px phone targets and visible keyboard/hover feedback; bound long labels and badges without dropping their text.

  Move System's primary/supporting panel layout, reference facts, and public availability rows to shared compiled columns, facts, and status components. Delete their replaced layout/row/status selectors. Retain native exact timestamps, zero counts, public-only metadata, availability tones, ordering, deduplication, and the five-row bound; health and totals still consider all advertised surfaces. Keep reference presentation independent of density and bound long metadata values.

  Finish System's StyleX migration with shared snapshot summaries, binary readiness indicators, ordered stages, semantic checks, and status pills; reuse shared totals for the edge-aligned band and panel paragraphs for supporting notes. Delete the entire System stylesheet. Keep update metadata visible on phones, retain full operation identifiers/diagnostics and host-owned health interpretation, and verify degraded/waiting states through the production Dashboard renderer. Isolate the pinned Bun 1.4.0 media-tokenizer JIT workaround to the compiler subprocess so larger style collections compile reliably without changing application runtime settings.

  Move Dashboard map frames, atlas summaries, canvases, responsive SVG roots, decorative coordinates, and empty states into shared compiled components. Delete their replaced map selectors. Preserve source totals, independent territory/index/label limits, exact SVG descriptions and geometry, source-owned focus behavior, both Network rendering paths, and separate phone crops. Keep registered provider visualizations authoritative and verify full-width empty maps without fabricating readiness or data.

  Compile map legends and territory indexes through shared components with explicit marker/tone props and native ARIA selection. Keep legend category interpretation and precedence in Dashboard, preserve full source labels, ranking and counts, and remove replaced legend/index CSS plus the mirrored active button class. Give phone territory controls 44px targets and keep dense-list guidance in flow beneath remainder copy. Validate the dense fixture through the public runtime schema while retaining its point/zone/relationship references.

  Move the remaining Dashboard SVG paint, typography, and animations into shared native SVG components and remove the entire map stylesheet. Keep category/status interpretation, sighting precedence, archived dimming, geometry, and full source values in Dashboard. Contours follow explicit group state rather than a styling class; reduced-motion marks stay visible and drawn. Bound and separate crowded territory labels using grapheme-safe visible abbreviation, retaining exact source titles, accessibility names, counts, IDs, and index records without moving nodes or contours.

  Move line-tab strips, triggers, and counts into shared compiled components, composed by both static operator tabs and UI-library widget tabs. Preserve native IDs, panels, source labels/counts, and host keyboard routing; selection paint follows ARIA even on hover. Bound overflow in narrow desktop panels, provide 44px phone targets and unclipped focus rings, respect reduced motion, and delete the 59 replaced Dashboard tab CSS lines. UI-library consumes the compiled shared runtime rather than adding another StyleX build pipeline.

  Compile pill tabs and filter controls through shared native choice components, removing another 108 Dashboard CSS lines. Keep filtering, search text, the twelve-option initial limit, selected overflow options, and empty-state interpretation in UI-library. Style selection from native ARIA rather than active classes and supply attention counts explicitly. Preserve native hiding, bound long labels, provide 44px phone controls and visible focus, and check both tab variants plus search/overflow/row restoration in Chromium.

  Compose widget action links through shared compiled navigation/link components. Preserve exact destinations, external target/rel behavior, full labels, and decorative indicators; provide bounded wrapping, 44px phone targets, visible focus, and reduced-motion-aware hover. Delete the replaced widget action rules and exercise native keyboard focus, external-link attributes, long labels, and actual ancestor hover in Chromium.

  Finish widget list and status-label migration through shared compiled components and delete the remaining 126-line widget stylesheet. Align record titles/descriptions/metadata with the standard 16/12/11 hierarchy, preserve exact source segments and full tags, keep zero description/trailing values in semantic slots, and bound long trailing statuses. Retain native list/filter attributes and hiding; UI-library keeps ordering, serialization, and status-tone interpretation. Add explicit label presentation to the existing shared status pill rather than another status renderer.

  Compile Dashboard body typography and climate-aware decorative layers through a shared native document-body component. Preserve the Paper/Instrument grain, vignette, layering, and pointer behavior. Remove the unused compatibility tab stylesheet, obsolete column entrance animation, and old theme-button overrides. Keep only the document reset; browser-check computed pseudo-element treatment in both climates. Move registered-widget invalid-data, empty, and pending messages to shared compiled paragraph presentation without changing wording or source conditions. Supply the immutable stylesheet to the standalone proximity site section and remove the final `.muted` rule. Give the shared renderer CSS an asset-specific declaration so downstream consumers do not need ambient CSS shims.

  Migrate CSS-renderer segmented tabs to shared compiled controls. Preserve native selection, count text (including zero), callbacks, and active-panel rendering; bound long labels and provide 44px phone targets and inset keyboard focus. Remove the replaced tab selectors. Migrate list filters to the same shared controls, preserving custom all-values, unclassified rows, counts, and empty states. Correct the leftover filter-container selector from tab migration and remove all replaced filter CSS. Explicitly map the contract’s `gap` emphasis to attention presentation; the former stylesheet incorrectly expected an `attention` source value.

  Compile action-form input, select, and checkbox-label presentation through shared StyleX, removing their legacy selectors. Use the configured console UI font rather than the undefined console-sans token. Preserve host control adapters, query-select styling, native validation, typed defaults, conditional labels, secret-field handling, and submission behavior; provide bounded fields, visible keyboard focus, and 44px phone targets without stretching native checkboxes.

  Compile action disclosure presentation through a shared native details/summary component, replacing the legacy disclosure stylesheet rules. Preserve native state and form edits, use immediate-parent open-state selectors to isolate nested disclosures, and provide bounded labels, visible keyboard focus, and 44px phone targets. App hosts retain their dialog adapter; presentation is explicit rather than inferred from class names.

  Compile action-result frames and definition-list facts through shared StyleX. Preserve declared-field projection, zero/false/null values, sensitive markers, polite announcements, and exact copy behavior. Bound long titles and values, expose complete values in native titles, and keep copy controls available at phone widths. Replace the old result selectors and browser-test the real mounted renderer rather than parallel result markup.

  Compile action-form grids and submit alignment through shared StyleX. Preserve two-column primary forms and single-column phone/sidebar forms, with bounded tracks for narrow regions. A named operator-aside container replaces legacy-class coupling while preserving physical portal boundaries and existing column markup; remove the replaced form layout CSS.

  Replace CSS-host action and confirmation button class generation with the existing shared compiled button vocabulary. Preserve native callbacks, disabled states, consequential-action confirmation, and row text actions. Bound long labels and honor reduced motion in shared buttons, including primary hover translation; verify real disabled and confirmation paths in the browser fixture.

  Compile table framing, cell hierarchy, alignment, native current-row paint, and compact-row visibility through shared StyleX. Preserve source-owned rows, values, links, actions, and compact eligibility. Keep unannotated rows in bounded scrolling tables at phone widths and align row controls explicitly. Remove replaced shared and Dashboard table rules; browser-test real mixed, fully annotated, and ordinary tables with exact row-action inputs.

  Remove audited obsolete Dashboard stats, filter-summary, alignment-class, group, and notice-modifier rules. Keep still-active renderer presentation instead of deleting by class-name resemblance. Move the remaining grouped-action alignment into its compiled style definition and remove the legacy action-group selector; guard retired selectors and production markup with regression assertions.

  Compile meter/progress layouts, typography, tone text, and native progress tracks/fills through shared StyleX. Preserve exact values, maximums, units, states, diagnostics, timestamps, zero, and absent-bar behavior; name native bars from authored labels. Retain bounded two-column card meters through a shared structural attribute. Remove replaced shared/Dashboard rules and Dashboard-only meter overrides. Test native data and all tones, plus production browser fixtures across widths and climates.

  Compile flow stations, connecting lines, captions, and details through shared StyleX. Preserve source order, statuses, direction metadata, full text, host caption slots, and card caption suppression. Bound station widths and keep active halos inside the scrolling desktop track; preserve vertical phone tracks. Remove replaced shared/Dashboard flow selectors; verify relational state paint and mutation, final-station line suppression, card scope, and overflow in Chromium.

  Finish shared notice framing: remove Dashboard-only box/paragraph overrides and the legacy notice class, explicitly own the left rule and zero other borders/radius in StyleX, and make compact gutters consistently override the base frame. Export the shared notice primitive. Preserve full text, line breaks, tones, links, and diagnostic disclosures; test both densities, untitled notices, all tones, and production browser composition.

  Compile spatial framing, canvas/overlay layout, SVG boundaries and relationship presentation, and radial center labels through shared StyleX. Preserve source geometry, viewBox/scaling, radii, relationship admission/tone precedence, and full labels. Remove replaced shared/Dashboard framing selectors while retaining point controls and caption/detail rules for their own migration. Verify both coordinate layouts and unchanged selection, related highlighting, focus, and Escape behavior in real browser fixtures.

  Finish the renderer/Dashboard presentation consolidation: compile spatial controls/captions/details, heads and standing status, action feedback, link placement, matrix cells, and empty states. Replace spatial state classes with native/explicit state attributes without changing relationship interpretation. Remove both legacy operator stylesheets and the old renderer stylesheet export; hosts consume the compiled asset only. Preserve source matrix column counts with working responsive stacking. Reuse the app UI confirmation modal with viewport portals and explicit caller-owned outside dismissal, retaining pending protections and custom confirmation classes.

  Complete Studio-owned StyleX presentation: library/records, editor fields and uploads/tags, source/preview/assist controls, Streamdown prose slots, publication controls, save/conflict/pipeline feedback, document/page-head placement, and responsive editor layout. Remove the remaining legacy Studio sheets and React style tags; retain only host document viewport rules and a scoped static CodeMirror vendor boundary. Keep safe-link and code-block controls, editing/selection behavior, permissions, full values, and the single phone header Save action. Compose control overrides explicitly through shared `xstyle` props, preserving native classes and dynamic variables without atomic-class order conflicts. Check desktop/tablet/phone presentation, disabled structured values, tag targets, and real upload/delete/invalid/conflict workflows; keep PNG approval separate.

  Add validated provider-authored `actionsLabel` for grouped list/matrix actions and `disclosureLabel` for disclosure cards. Publishing supplies “Queue options” and “Review failure”; failure headings/metadata remain visible independently of the trigger. Preserve full diagnostics and retry/removal/reorder controls through host disclosure adapters. Remove menu labels when permissions remove all actions, reject invalid/misplaced labels, and retain existing generic presentation when labels are omitted.

  Use explicit lightweight link triggers for subordinate grouped row actions in both app sheets and native disclosures. Preserve available/disabled choices, source labels, action execution, native open state, and dialog behavior; keep phone targets at least 44px high. No workspace-specific styling or inferred provider labels are introduced.

  The joint workspace review also removes inherited responsive padding and scrolling from embedded renderer frames, with desktop/tablet/phone regression coverage, and presents Site publication status as a flat section rather than a feature card without changing its facts or actions.

  Include React UI sources in the lint task's cache inputs so UI-only edits cannot reuse stale lint results.

  Keep the Overview activity section visible with an honest empty state when attention exists but the in-memory activity feed is empty after restart. Retain the combined quiet state when both are empty. Cover this mixed state separately instead of relying only on populated synthetic activity.

  Check empty, streaming, outage, build-failure, and dense source states through disposable production-provider fixtures. Combine Overview's empty attention/activity explanation; show Chat's retained-draft guidance despite its disabled history query, without an empty Working set. Avoid claiming an Inbox all-clear when sources are unavailable. Admit complete diagnostic records using the existing 100,000-character source-text bound rather than the 4,000-character prose bound, preserving long build failures and their final identifiers. Give shared phone dialog close controls 44px targets and matching heading clearance. Remove empty Chat session rails and Publishing queue tabs, and give an empty Inbox actionable guidance without a redundant pager while retaining selected source content across filters. Place Site failures and active builds above the supporting columns, with shared spacing between successive tab blocks in both hosts. Preserve default visual cases and keep scenario captures separate from unapproved PNG baselines.

  Apply the reviewed Overview / Chat / Library / Work / Admin / System navigation. Keep Account profile-only, preserve admitted attention counts and collapse preferences, and remove empty leaves on direct destinations. Route Account through the existing draft guard; same-page profile and primary navigation retain edits and session/tab queries. Keep mobile Browse groups independently collapsible without a duplicate dock. Compile the complete shell header and profile menu styling with StyleX, delete its handwritten sheet, and let workspace headings use the available canvas instead of retaining the old two-rail width cap.

- Updated dependencies [[`4dba750`](https://github.com/rizom-ai/brains/commit/4dba750e83322faa22aa608c32504c115ea15907)]:
  - @brains/operator-view-react@0.2.0-alpha.365
  - @brains/plugins@0.2.0-alpha.365
  - @brains/contracts@0.2.0-alpha.365
  - @brains/utils@0.2.0-alpha.365

## 0.2.0-alpha.364

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.364
  - @brains/utils@0.2.0-alpha.364
  - @brains/plugins@0.2.0-alpha.364

## 0.2.0-alpha.363

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.363
  - @brains/utils@0.2.0-alpha.363
  - @brains/plugins@0.2.0-alpha.363

## 0.2.0-alpha.362

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.362
  - @brains/utils@0.2.0-alpha.362
  - @brains/plugins@0.2.0-alpha.362

## 0.2.0-alpha.361

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.361
  - @brains/utils@0.2.0-alpha.361
  - @brains/plugins@0.2.0-alpha.361

## 0.2.0-alpha.360

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.360
  - @brains/utils@0.2.0-alpha.360
  - @brains/plugins@0.2.0-alpha.360

## 0.2.0-alpha.359

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.359
  - @brains/utils@0.2.0-alpha.359
  - @brains/plugins@0.2.0-alpha.359

## 0.2.0-alpha.358

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.358
  - @brains/utils@0.2.0-alpha.358
  - @brains/plugins@0.2.0-alpha.358

## 0.2.0-alpha.357

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.357
  - @brains/utils@0.2.0-alpha.357
  - @brains/plugins@0.2.0-alpha.357

## 0.2.0-alpha.356

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.356
  - @brains/utils@0.2.0-alpha.356
  - @brains/plugins@0.2.0-alpha.356

## 0.2.0-alpha.355

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.355
  - @brains/utils@0.2.0-alpha.355

## 0.2.0-alpha.354

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.354
  - @brains/utils@0.2.0-alpha.354

## 0.2.0-alpha.353

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.353
  - @brains/utils@0.2.0-alpha.353

## 0.2.0-alpha.352

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.352
  - @brains/utils@0.2.0-alpha.352

## 0.2.0-alpha.351

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.351
  - @brains/utils@0.2.0-alpha.351

## 0.2.0-alpha.350

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.350
  - @brains/utils@0.2.0-alpha.350

## 0.2.0-alpha.349

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.349
  - @brains/utils@0.2.0-alpha.349

## 0.2.0-alpha.348

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.348
  - @brains/utils@0.2.0-alpha.348

## 0.2.0-alpha.347

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.347
  - @brains/utils@0.2.0-alpha.347

## 0.2.0-alpha.346

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.346
  - @brains/utils@0.2.0-alpha.346

## 0.2.0-alpha.345

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.345
  - @brains/utils@0.2.0-alpha.345

## 0.2.0-alpha.344

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.344
  - @brains/utils@0.2.0-alpha.344

## 0.2.0-alpha.343

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.343
  - @brains/utils@0.2.0-alpha.343

## 0.2.0-alpha.342

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.342
  - @brains/utils@0.2.0-alpha.342

## 0.2.0-alpha.341

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.341
  - @brains/utils@0.2.0-alpha.341

## 0.2.0-alpha.340

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.340
  - @brains/utils@0.2.0-alpha.340

## 0.2.0-alpha.339

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.339
  - @brains/utils@0.2.0-alpha.339

## 0.2.0-alpha.338

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.338
  - @brains/utils@0.2.0-alpha.338

## 0.2.0-alpha.337

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.337
  - @brains/utils@0.2.0-alpha.337

## 0.2.0-alpha.336

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.336
  - @brains/utils@0.2.0-alpha.336

## 0.2.0-alpha.335

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.335
  - @brains/utils@0.2.0-alpha.335

## 0.2.0-alpha.334

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.334
  - @brains/utils@0.2.0-alpha.334

## 0.2.0-alpha.333

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.333
  - @brains/utils@0.2.0-alpha.333

## 0.2.0-alpha.332

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.332
  - @brains/utils@0.2.0-alpha.332

## 0.2.0-alpha.331

### Patch Changes

- [#180](https://github.com/rizom-ai/brains/pull/180) [`62db779`](https://github.com/rizom-ai/brains/commit/62db77946a964aaba655d5fc68b40a13e1e9139d) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Keep Agent Network skill filtering valid by deriving both filter choices and row memberships from the complete normalized tag set. Shared tags and Brain-only gaps still rank first, but agent-only tags are no longer omitted and shared tags are no longer truncated.

  Declarative list filters now accept the complete bounded membership space. Filters initially show 12 choices, expose searchable overflow and a Show all control, and preserve the selected choice when collapsed. Skill ingestion independently limits each skill to 30 non-empty tags of at most 120 characters.

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.331
  - @brains/utils@0.2.0-alpha.331

## 0.2.0-alpha.330

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.330
  - @brains/utils@0.2.0-alpha.330

## 0.2.0-alpha.329

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.329
  - @brains/utils@0.2.0-alpha.329

## 0.2.0-alpha.328

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.328
  - @brains/utils@0.2.0-alpha.328

## 0.2.0-alpha.327

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.327
  - @brains/utils@0.2.0-alpha.327

## 0.2.0-alpha.326

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.326
  - @brains/utils@0.2.0-alpha.326

## 0.2.0-alpha.325

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.325
  - @brains/utils@0.2.0-alpha.325

## 0.2.0-alpha.324

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.324
  - @brains/utils@0.2.0-alpha.324

## 0.2.0-alpha.323

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.323
  - @brains/utils@0.2.0-alpha.323

## 0.2.0-alpha.322

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.322
  - @brains/utils@0.2.0-alpha.322

## 0.2.0-alpha.321

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.321
  - @brains/utils@0.2.0-alpha.321

## 0.2.0-alpha.320

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.320
  - @brains/utils@0.2.0-alpha.320

## 0.2.0-alpha.319

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.319
  - @brains/utils@0.2.0-alpha.319

## 0.2.0-alpha.318

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.318
  - @brains/utils@0.2.0-alpha.318

## 0.2.0-alpha.317

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.317
  - @brains/utils@0.2.0-alpha.317

## 0.2.0-alpha.316

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.316
  - @brains/utils@0.2.0-alpha.316

## 0.2.0-alpha.315

### Patch Changes

- Updated dependencies []:
  - @brains/contracts@0.2.0-alpha.315
  - @brains/utils@0.2.0-alpha.315

## 0.2.0-alpha.314

### Patch Changes

- [`17507e8`](https://github.com/rizom-ai/brains/commit/17507e806efc5fde1c30496700de74b53575d350) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Renderer-neutral SSR contracts.

  `ImageRenderer` was `marked`'s `renderer.image` callback signature —
  `(href, title: string | null, text)` — re-exported from the component library
  and made the build engine's public contract, so swapping the markdown library
  would have been a breaking change to `@brains/site-engine`'s API.
  `HeadProps`/`HeadCollectorInterface` had the same inverted ownership.

  Both now live in `@brains/contracts` with library-neutral shapes:
  `ImageRenderer` takes a `RenderedImageRef` (`{href, alt, title?}`), and
  `markdown-html` adapts marked's AST to it at the boundary that owns the marked
  dependency. ui-library re-exports the types, so template imports are unchanged.

- [`b1263e7`](https://github.com/rizom-ai/brains/commit/b1263e72c9448cbff519732cf001a0cd1c2203ec) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Small internal dedups and surface fixes across the site rendering stack.

  - site-engine's head collector and HTML shell each carried their own copy of
    the essential head tags; they now share `essentialHeadTags()`, whose asset
    paths are declared inputs instead of strings buried in two modules. The
    collector's private `escapeHtml` gives way to the shared one, and the HTML
    shell's default title is now escaped (it was interpolated raw).
  - `resolvedSiteImageSchema` was declared twice inside site-engine; it now
    lives once next to the `ResolvedSiteImage` interface it validates.
    `UISlotRegistry.getSlot` returns the public registration shape instead of an
    unexported internal type, and its two unregister methods share one prune.
  - ui-library's `ContentSection` — a full component with zero usages, whose
    items branch reimplemented `ContentList` with drifted markup — is deleted;
    the `ContentItem` type it hosted moves to `ContentListItem`.
  - content-formatters' barrel enumerates its exports explicitly instead of
    three wildcard re-exports.

- Updated dependencies [[`9bd1925`](https://github.com/rizom-ai/brains/commit/9bd192562923351e62909c7a0662eeeb46453303), [`d339319`](https://github.com/rizom-ai/brains/commit/d339319dabea7f856b69c829e46d3937254880d3), [`ae06107`](https://github.com/rizom-ai/brains/commit/ae06107694a825378e23183c26261c91166edfdf), [`17507e8`](https://github.com/rizom-ai/brains/commit/17507e806efc5fde1c30496700de74b53575d350), [`497fbc0`](https://github.com/rizom-ai/brains/commit/497fbc0f6d672e23afd5263a519c4e73a740c2c5)]:
  - @brains/contracts@0.2.0-alpha.314
  - @brains/utils@0.2.0-alpha.314

## 0.2.0-alpha.313

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.313

## 0.2.0-alpha.312

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.312

## 0.2.0-alpha.311

### Patch Changes

- Updated dependencies [[`0b4d2bc`](https://github.com/rizom-ai/brains/commit/0b4d2bca39b83d60183c0040f63f4bb9c2f9d029)]:
  - @brains/utils@0.2.0-alpha.311

## 0.2.0-alpha.310

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.310

## 0.2.0-alpha.309

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.309

## 0.2.0-alpha.308

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.308

## 0.2.0-alpha.307

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.307

## 0.2.0-alpha.306

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.306

## 0.2.0-alpha.305

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.305

## 0.2.0-alpha.304

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.304

## 0.2.0-alpha.303

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.303

## 0.2.0-alpha.302

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.302

## 0.2.0-alpha.301

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.301

## 0.2.0-alpha.300

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.300

## 0.2.0-alpha.299

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.299

## 0.2.0-alpha.298

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.298

## 0.2.0-alpha.297

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.297

## 0.2.0-alpha.296

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.296

## 0.2.0-alpha.295

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.295

## 0.2.0-alpha.294

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.294

## 0.2.0-alpha.293

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.293

## 0.2.0-alpha.292

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.292

## 0.2.0-alpha.291

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.291

## 0.2.0-alpha.290

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.290

## 0.2.0-alpha.289

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.289

## 0.2.0-alpha.288

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.288

## 0.2.0-alpha.287

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.287

## 0.2.0-alpha.286

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.286

## 0.2.0-alpha.285

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.285

## 0.2.0-alpha.284

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.284

## 0.2.0-alpha.283

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.283

## 0.2.0-alpha.282

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.282

## 0.2.0-alpha.281

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.281

## 0.2.0-alpha.280

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.280

## 0.2.0-alpha.279

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.279

## 0.2.0-alpha.278

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.278

## 0.2.0-alpha.277

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.277

## 0.2.0-alpha.276

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.276

## 0.2.0-alpha.275

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.275

## 0.2.0-alpha.274

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.274

## 0.2.0-alpha.273

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.273

## 0.2.0-alpha.272

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.272

## 0.2.0-alpha.271

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.271

## 0.2.0-alpha.270

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.270

## 0.2.0-alpha.269

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.269

## 0.2.0-alpha.268

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.268

## 0.2.0-alpha.267

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.267

## 0.2.0-alpha.266

### Patch Changes

- Updated dependencies [[`e70ab12`](https://github.com/rizom-ai/brains/commit/e70ab12745c6cf757f685389f4cd6de8991de95f)]:
  - @brains/utils@0.2.0-alpha.266

## 0.2.0-alpha.265

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.265

## 0.2.0-alpha.264

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.264

## 0.2.0-alpha.263

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.263

## 0.2.0-alpha.262

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.262

## 0.2.0-alpha.261

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.261

## 0.2.0-alpha.260

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.260

## 0.2.0-alpha.259

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.259

## 0.2.0-alpha.258

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.258

## 0.2.0-alpha.257

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.257

## 0.2.0-alpha.256

### Patch Changes

- Updated dependencies [[`1e45eca`](https://github.com/rizom-ai/brains/commit/1e45ecaaed5351964cbf8a0754a301507b15c298)]:
  - @brains/utils@0.2.0-alpha.256

## 0.2.0-alpha.255

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.255

## 0.2.0-alpha.254

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.254

## 0.2.0-alpha.253

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.253

## 0.2.0-alpha.252

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.252

## 0.2.0-alpha.251

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.251

## 0.2.0-alpha.250

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.250

## 0.2.0-alpha.249

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.249

## 0.2.0-alpha.248

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.248

## 0.2.0-alpha.247

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.247

## 0.2.0-alpha.246

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.246

## 0.2.0-alpha.245

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.245

## 0.2.0-alpha.244

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.244

## 0.2.0-alpha.243

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.243

## 0.2.0-alpha.242

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.242

## 0.2.0-alpha.241

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.241

## 0.2.0-alpha.240

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.240

## 0.2.0-alpha.239

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.239

## 0.2.0-alpha.238

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.238

## 0.2.0-alpha.237

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.237

## 0.2.0-alpha.236

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.236

## 0.2.0-alpha.235

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.235

## 0.2.0-alpha.234

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.234

## 0.2.0-alpha.233

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.233

## 0.2.0-alpha.232

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.232

## 0.2.0-alpha.231

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.231

## 0.2.0-alpha.230

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.230

## 0.2.0-alpha.229

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.229

## 0.2.0-alpha.228

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.228

## 0.2.0-alpha.227

### Patch Changes

- Updated dependencies [[`5c1bed1`](https://github.com/rizom-ai/brains/commit/5c1bed1134f92701f4ead9b25a6f432cd208ac29)]:
  - @brains/utils@0.2.0-alpha.227

## 0.2.0-alpha.226

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.226

## 0.2.0-alpha.225

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.225

## 0.2.0-alpha.224

### Patch Changes

- Updated dependencies [[`b7c5df6`](https://github.com/rizom-ai/brains/commit/b7c5df61ebe0aa44f6b786695f16daa7ee151e61)]:
  - @brains/utils@0.2.0-alpha.224

## 0.2.0-alpha.223

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.223

## 0.2.0-alpha.222

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.222

## 0.2.0-alpha.221

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.221

## 0.2.0-alpha.220

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.220

## 0.2.0-alpha.219

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.219

## 0.2.0-alpha.218

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.218

## 0.2.0-alpha.217

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.217

## 0.2.0-alpha.216

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.216

## 0.2.0-alpha.215

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.215

## 0.2.0-alpha.214

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.214

## 0.2.0-alpha.213

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.213

## 0.2.0-alpha.212

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.212

## 0.2.0-alpha.211

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.211

## 0.2.0-alpha.210

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.210

## 0.2.0-alpha.209

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.209

## 0.2.0-alpha.208

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.208

## 0.2.0-alpha.207

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.207

## 0.2.0-alpha.206

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.206

## 0.2.0-alpha.205

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.205

## 0.2.0-alpha.204

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.204

## 0.2.0-alpha.203

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.203

## 0.2.0-alpha.202

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.202

## 0.2.0-alpha.201

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.201

## 0.2.0-alpha.200

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.200

## 0.2.0-alpha.199

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.199

## 0.2.0-alpha.198

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.198

## 0.2.0-alpha.197

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.197

## 0.2.0-alpha.196

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.196

## 0.2.0-alpha.195

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.195

## 0.2.0-alpha.194

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.194

## 0.2.0-alpha.193

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.193

## 0.2.0-alpha.192

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.192

## 0.2.0-alpha.191

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.191

## 0.2.0-alpha.190

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.190

## 0.2.0-alpha.189

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.189

## 0.2.0-alpha.188

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.188

## 0.2.0-alpha.187

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.187

## 0.2.0-alpha.186

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.186

## 0.2.0-alpha.185

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.185

## 0.2.0-alpha.184

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.184

## 0.2.0-alpha.183

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.183

## 0.2.0-alpha.182

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.182

## 0.2.0-alpha.181

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.181

## 0.2.0-alpha.180

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.180

## 0.2.0-alpha.179

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.179

## 0.2.0-alpha.178

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.178

## 0.2.0-alpha.177

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.177

## 0.2.0-alpha.176

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.176

## 0.2.0-alpha.175

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.175

## 0.2.0-alpha.174

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.174

## 0.2.0-alpha.173

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.173

## 0.2.0-alpha.172

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.172

## 0.2.0-alpha.171

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.171

## 0.2.0-alpha.170

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.170

## 0.2.0-alpha.169

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.169

## 0.2.0-alpha.168

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.168

## 0.2.0-alpha.167

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.167

## 0.2.0-alpha.166

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.166

## 0.2.0-alpha.165

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.165

## 0.2.0-alpha.164

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.164

## 0.2.0-alpha.163

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.163

## 0.2.0-alpha.162

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.162

## 0.2.0-alpha.161

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.161

## 0.2.0-alpha.160

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.160

## 0.2.0-alpha.159

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.159

## 0.2.0-alpha.158

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.158

## 0.2.0-alpha.157

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.157

## 0.2.0-alpha.156

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.156

## 0.2.0-alpha.155

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.155

## 0.2.0-alpha.154

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.154

## 0.2.0-alpha.153

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.153

## 0.2.0-alpha.152

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.152

## 0.2.0-alpha.151

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.151

## 0.2.0-alpha.150

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.150

## 0.2.0-alpha.149

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.149

## 0.2.0-alpha.148

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.148

## 0.2.0-alpha.147

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.147

## 0.2.0-alpha.146

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.146

## 0.2.0-alpha.145

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.145

## 0.2.0-alpha.144

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.144

## 0.2.0-alpha.143

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.143

## 0.2.0-alpha.142

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.142

## 0.2.0-alpha.141

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.141

## 0.2.0-alpha.140

### Patch Changes

- Updated dependencies [[`a30edc7`](https://github.com/rizom-ai/brains/commit/a30edc7ac66807c66cba2bc94e78206f133710d6), [`cea906c`](https://github.com/rizom-ai/brains/commit/cea906c689d40dee5f06ab949d5289c2660bfd37)]:
  - @brains/utils@0.2.0-alpha.140

## 0.2.0-alpha.139

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.139

## 0.2.0-alpha.138

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.138

## 0.2.0-alpha.137

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.137

## 0.2.0-alpha.136

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.136

## 0.2.0-alpha.135

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.135

## 0.2.0-alpha.134

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.134

## 0.2.0-alpha.133

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.133

## 0.2.0-alpha.132

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.132

## 0.2.0-alpha.131

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.131

## 0.2.0-alpha.130

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.130

## 0.2.0-alpha.129

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.129

## 0.2.0-alpha.128

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.128

## 0.2.0-alpha.127

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.127

## 0.2.0-alpha.126

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.126

## 0.2.0-alpha.125

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.125

## 0.2.0-alpha.124

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.124

## 0.2.0-alpha.123

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.123

## 0.2.0-alpha.122

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.122

## 0.2.0-alpha.121

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.121

## 0.2.0-alpha.120

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.120

## 0.2.0-alpha.119

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.119

## 0.2.0-alpha.118

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.118

## 0.2.0-alpha.117

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.117

## 0.2.0-alpha.116

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.116

## 0.2.0-alpha.115

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.115

## 0.2.0-alpha.114

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.114

## 0.2.0-alpha.113

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.113

## 0.2.0-alpha.112

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.112

## 0.2.0-alpha.111

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.111

## 0.2.0-alpha.110

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.110

## 0.2.0-alpha.109

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.109

## 0.2.0-alpha.108

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.108

## 0.2.0-alpha.107

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.107

## 0.2.0-alpha.106

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.106

## 0.2.0-alpha.105

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.105

## 0.2.0-alpha.104

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.104

## 0.2.0-alpha.103

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.103

## 0.2.0-alpha.102

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.102

## 0.2.0-alpha.101

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.101

## 0.2.0-alpha.100

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.100

## 0.2.0-alpha.99

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.99

## 0.2.0-alpha.98

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.98

## 0.2.0-alpha.97

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.97

## 0.2.0-alpha.96

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.96

## 0.2.0-alpha.95

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.95

## 0.2.0-alpha.94

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.94

## 0.2.0-alpha.93

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.93

## 0.2.0-alpha.92

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.92

## 0.2.0-alpha.91

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.91

## 0.2.0-alpha.90

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.90

## 0.2.0-alpha.89

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.89

## 0.2.0-alpha.88

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.88

## 0.2.0-alpha.87

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.87

## 0.2.0-alpha.86

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.86

## 0.2.0-alpha.85

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.85

## 0.2.0-alpha.84

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.84

## 0.2.0-alpha.83

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.83

## 0.2.0-alpha.82

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.82

## 0.2.0-alpha.81

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.81

## 0.2.0-alpha.80

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.80

## 0.2.0-alpha.79

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.79

## 0.2.0-alpha.78

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.78

## 0.2.0-alpha.77

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.77

## 0.2.0-alpha.76

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.76

## 0.2.0-alpha.75

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.75

## 0.2.0-alpha.74

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.74

## 0.2.0-alpha.73

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.73

## 0.2.0-alpha.72

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.72

## 0.2.0-alpha.71

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.71

## 0.2.0-alpha.70

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.70

## 0.2.0-alpha.69

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.69

## 0.2.0-alpha.68

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.68

## 0.2.0-alpha.67

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.67

## 0.2.0-alpha.66

### Patch Changes

- Updated dependencies []:
  - @brains/utils@0.2.0-alpha.66

## 0.2.0-alpha.65

## 0.2.0-alpha.64

## 0.2.0-alpha.63

## 0.2.0-alpha.62

## 0.2.0-alpha.61

## 0.2.0-alpha.60

## 0.2.0-alpha.59

## 0.2.0-alpha.58

## 0.2.0-alpha.57

## 0.2.0-alpha.56

## 0.2.0-alpha.55

## 0.2.0-alpha.54

## 0.2.0-alpha.53

## 0.2.0-alpha.52

### Patch Changes

- [`22bb0fc`](https://github.com/rizom-ai/brains/commit/22bb0fc26d76e6b48fa9952fe4eb0ce560d04cf0) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Generalize `@rizom/ui`'s `Wordmark` and add a wordmark slot to the brain header so non-rizom sites (like yeehaa.io) can render a structured `name.suffix` brand mark.
  - `Wordmark` now accepts an optional `name` prop (defaulting to `"rizom"`) and widens `brandSuffix` to `RizomBrandSuffix | string`. Unknown suffixes fall back to `text-accent` for the dot color.
  - Brain `Header` accepts a `wordmark?: ComponentChildren` prop that, when provided, replaces the default title/logo rendering.
  - `ProfessionalLayout` forwards a new `wordmark` prop through to `Header` so site packages can override the header brand mark without rewriting the layout.

## 0.2.0-alpha.51

### Patch Changes

- [`2988101`](https://github.com/rizom-ai/brains/commit/29881019994e060d8ae18d73586d98014bba1d66) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Tighten typography and editorial layout on the professional site to match the rizom-aligned mock. Load Fraunces with the SOFT axis range (was inert), introduce `--color-rule` / `--color-rule-strong` / `--color-accent-soft` / `--color-bg-deep` tokens and matching utilities, refine the light palette toward the mock's warmer cream, and wire `.hero-bg-pattern` / `.cta-bg-pattern` / `.section-divider` / `.section-rule` to actual CSS rules. UI library updates: 3-column header (wordmark | nav | toggle), `.nav-link` utility, single-moon ThemeToggle, editorial entry styling with hover→accent + 1px rule separators, mono pill CTA button, and a footer wordmark size override. Drop the unused `--font-serif` token + `.font-serif` utility.

## 0.2.0-alpha.50

## 0.2.0-alpha.49

## 0.2.0-alpha.48

## 0.2.0-alpha.47

## 0.2.0-alpha.46

## 0.2.0-alpha.45

## 0.2.0-alpha.44

## 0.2.0-alpha.43

## 0.2.0-alpha.42

## 0.2.0-alpha.41

## 0.2.0-alpha.40

## 0.2.0-alpha.39

## 0.2.0-alpha.38

## 0.2.0-alpha.37

## 0.2.0-alpha.36

## 0.2.0-alpha.35

## 0.2.0-alpha.34

## 0.2.0-alpha.33

## 0.2.0-alpha.32

## 0.2.0-alpha.31

## 0.2.0-alpha.30

## 0.2.0-alpha.29

## 0.2.0-alpha.28

## 0.2.0-alpha.27

## 0.2.0-alpha.26

## 0.2.0-alpha.25

## 0.2.0-alpha.24

## 0.2.0-alpha.23

## 0.2.0-alpha.22

## 0.2.0-alpha.21

## 0.2.0-alpha.20

## 0.2.0-alpha.19

## 0.2.0-alpha.18

## 0.2.0-alpha.17

## 0.2.0-alpha.16

## 0.2.0-alpha.15

## 0.2.0-alpha.14

## 0.2.0-alpha.13

## 0.2.0-alpha.12

## 0.2.0-alpha.11

## 0.2.0-alpha.10

## 0.2.0-alpha.9

## 0.2.0-alpha.8

## 0.2.0-alpha.7

## 0.2.0-alpha.6

## 0.2.0-alpha.5

## 0.2.0-alpha.4

## 0.2.0-alpha.3

## 0.2.0-alpha.2

## 0.2.0-alpha.1

## 1.0.1-alpha.17
