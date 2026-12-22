# @brains/theme-rizom

## 0.2.0-alpha.250

### Patch Changes

- Updated dependencies [[`6e9b143`](https://github.com/rizom-ai/brains/commit/6e9b143ef8f5565c9d221343deb3d2cfe4edebe0)]:
  - @rizom/theme-default@0.2.0-alpha.242

## 0.2.0-alpha.249

### Patch Changes

- Updated dependencies [[`4e06991`](https://github.com/rizom-ai/brains/commit/4e0699134bf2eab78637ae9deeeb85dda00f9c76)]:
  - @rizom/theme-default@0.2.0-alpha.241

## 0.2.0-alpha.248

### Patch Changes

- Updated dependencies [[`1d199f9`](https://github.com/rizom-ai/brains/commit/1d199f9a9c43fde18dba1d131c73028c4e59e9bf)]:
  - @rizom/theme-default@0.2.0-alpha.240

## 0.2.0-alpha.247

### Patch Changes

- Updated dependencies [[`90ac773`](https://github.com/rizom-ai/brains/commit/90ac773dcc8410a0096cafa6d6e1d76b4fa301b8)]:
  - @rizom/theme-default@0.2.0-alpha.239

## 0.2.0-alpha.246

### Patch Changes

- Updated dependencies [[`ee16357`](https://github.com/rizom-ai/brains/commit/ee1635730fbdd5af35e1a7a41c61a3f935594a09)]:
  - @rizom/theme-default@0.2.0-alpha.238

## 0.2.0-alpha.245

### Patch Changes

- Updated dependencies [[`1fd0246`](https://github.com/rizom-ai/brains/commit/1fd0246b9ef7af2b5fbb6d27d693687c9fe807c1)]:
  - @rizom/theme-default@0.2.0-alpha.237

## 0.2.0-alpha.244

### Patch Changes

- [#1275](https://github.com/rizom-ai/brains/pull/1275) [`1fd0246`](https://github.com/rizom-ai/brains/commit/1fd0246b9ef7af2b5fbb6d27d693687c9fe807c1) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Words on colored buttons and small colored labels meet WCAG AA contrast (4.5:1):

  - In the Rizom theme's dark mode, words on the bright amber (the public dashboard's Ask button, Studio's buttons, forms) are dark instead of white. In light mode the amber is a shade deeper, so white words on it and amber text on paper both read clearly.
  - The docs pages' main button sets its words in the theme's ink for the accent instead of always white, which was hard to read on a bright accent.
  - A site footer's column labels use the full accent color instead of a faded one.

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.236

## 0.2.0-alpha.243

### Patch Changes

- [#1268](https://github.com/rizom-ai/brains/pull/1268) [`b3672ac`](https://github.com/rizom-ai/brains/commit/b3672aca42f28facd998fd94601dcc1d3ccddff3) Thanks [@yeehaa123](https://github.com/yeehaa123)! - In the Rizom theme's dark mode, small muted text (dates, labels, counts) is a shade brighter, so it meets WCAG AA contrast (4.5:1) on every dark background, including the public dashboard. Light mode is unchanged.
- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.236

## 0.2.0-alpha.242

### Patch Changes

- Updated dependencies [[`b3672ac`](https://github.com/rizom-ai/brains/commit/b3672aca42f28facd998fd94601dcc1d3ccddff3)]:
  - @rizom/theme-default@0.2.0-alpha.236

## 0.2.0-alpha.241

### Patch Changes

- [#1001](https://github.com/rizom-ai/brains/pull/1001) [`eaccaa1`](https://github.com/rizom-ai/brains/commit/eaccaa13fc1d2cd28e794c206a222bd3021031f7) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Studio's small text now reads at WCAG AA contrast (4.5:1) in every shipped theme and in both climates. Accent-colored text (the active rail number, links, the "required" marker, chat sessions) uses a new `--console-accent-text` token, the theme's accent pulled toward its text color, so a light accent such as rizom.ai's brass stays legible on paper. In the Rizom theme's paper climate, muted text is darker and success ink is the base's readable green instead of the dark mode's terminal green.
- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.235

## 0.2.0-alpha.240

### Patch Changes

- [#809](https://github.com/rizom-ai/brains/pull/809) [`192e9b2`](https://github.com/rizom-ai/brains/commit/192e9b28df271bffbb6b26f9a1460b54a6c00438) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Decks show on sites that use the Rizom theme. The theme's scroll-in utility hid every element with the class `.reveal` until a script added `.visible`, and no site loads that script any more; reveal.js names its presentation container `.reveal`, so every deck rendered as an empty page. The unused scroll-in rules are removed.
- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.235

## 0.2.0-alpha.239

### Patch Changes

- Updated dependencies [[`51a88ae`](https://github.com/rizom-ai/brains/commit/51a88ae3bd81a31c2cd8519f8f38781966af5b44)]:
  - @rizom/theme-default@0.2.0-alpha.235

## 0.2.0-alpha.238

### Patch Changes

- [`980d2f4`](https://github.com/rizom-ai/brains/commit/980d2f4758e6472166cb656d7b6910672220bec6) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Drop the 23 `--rizom-btn-*` declarations that `@rizom/theme-default` (which
  this theme composes at runtime) now declares as shared defaults; only this
  theme's genuine deltas remain.
- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.234

## 0.2.0-alpha.237

### Patch Changes

- Updated dependencies [[`b2e45ab`](https://github.com/rizom-ai/brains/commit/b2e45ab653f68fb995821e84143d3be39e9a8dd5)]:
  - @rizom/theme-default@0.2.0-alpha.234

## 0.2.0-alpha.236

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.233

## 0.2.0-alpha.235

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.233

## 0.2.0-alpha.234

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.233

## 0.2.0-alpha.233

### Patch Changes

- Updated dependencies [[`76a29f9`](https://github.com/rizom-ai/brains/commit/76a29f93e5b53044d0b59fecf36831fda8aa6a24)]:
  - @rizom/theme-default@0.2.0-alpha.233

## 0.2.0-alpha.232

### Patch Changes

- Updated dependencies [[`8ec2bd7`](https://github.com/rizom-ai/brains/commit/8ec2bd745e2aa25c61f48216e7552c48e6466361)]:
  - @rizom/theme-default@0.2.0-alpha.232

## 0.2.0-alpha.231

### Patch Changes

- Updated dependencies [[`c7547f5`](https://github.com/rizom-ai/brains/commit/c7547f5dfa2756cfded40800b7fdb76a8375ef4f)]:
  - @rizom/theme-default@0.2.0-alpha.231

## 0.2.0-alpha.230

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.230

## 0.2.0-alpha.229

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.229

## 0.2.0-alpha.228

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.228

## 0.2.0-alpha.227

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.227

## 0.2.0-alpha.226

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.226

## 0.2.0-alpha.225

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.225

## 0.2.0-alpha.224

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.224

## 0.2.0-alpha.223

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.223

## 0.2.0-alpha.222

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.222

## 0.2.0-alpha.221

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.221

## 0.2.0-alpha.220

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.220

## 0.2.0-alpha.219

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.219

## 0.2.0-alpha.218

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.218

## 0.2.0-alpha.217

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.217

## 0.2.0-alpha.216

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.216

## 0.2.0-alpha.215

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.215

## 0.2.0-alpha.214

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.214

## 0.2.0-alpha.213

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.213

## 0.2.0-alpha.212

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.212

## 0.2.0-alpha.211

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.211

## 0.2.0-alpha.210

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.210

## 0.2.0-alpha.209

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.209

## 0.2.0-alpha.208

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.208

## 0.2.0-alpha.207

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.207

## 0.2.0-alpha.206

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.206

## 0.2.0-alpha.205

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.205

## 0.2.0-alpha.204

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.204

## 0.2.0-alpha.203

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.203

## 0.2.0-alpha.202

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.202

## 0.2.0-alpha.201

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.201

## 0.2.0-alpha.200

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.200

## 0.2.0-alpha.199

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.199

## 0.2.0-alpha.198

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.198

## 0.2.0-alpha.197

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.197

## 0.2.0-alpha.196

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.196

## 0.2.0-alpha.195

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.195

## 0.2.0-alpha.194

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.194

## 0.2.0-alpha.193

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.193

## 0.2.0-alpha.192

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.192

## 0.2.0-alpha.191

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.191

## 0.2.0-alpha.190

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.190

## 0.2.0-alpha.189

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.189

## 0.2.0-alpha.188

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.188

## 0.2.0-alpha.187

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.187

## 0.2.0-alpha.186

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.186

## 0.2.0-alpha.185

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.185

## 0.2.0-alpha.184

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.184

## 0.2.0-alpha.183

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.183

## 0.2.0-alpha.182

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.182

## 0.2.0-alpha.181

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.181

## 0.2.0-alpha.180

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.180

## 0.2.0-alpha.179

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.179

## 0.2.0-alpha.178

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.178

## 0.2.0-alpha.177

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.177

## 0.2.0-alpha.176

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.176

## 0.2.0-alpha.175

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.175

## 0.2.0-alpha.174

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.174

## 0.2.0-alpha.173

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.173

## 0.2.0-alpha.172

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.172

## 0.2.0-alpha.171

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.171

## 0.2.0-alpha.170

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.170

## 0.2.0-alpha.169

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.169

## 0.2.0-alpha.168

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.168

## 0.2.0-alpha.167

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.167

## 0.2.0-alpha.166

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.166

## 0.2.0-alpha.165

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.165

## 0.2.0-alpha.164

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.164

## 0.2.0-alpha.163

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.163

## 0.2.0-alpha.162

### Patch Changes

- Updated dependencies [[`457e95f`](https://github.com/rizom-ai/brains/commit/457e95f38476ef5fdc2b676ae83153de6be66599)]:
  - @rizom/theme-default@0.2.0-alpha.162

## 0.2.0-alpha.161

### Patch Changes

- Updated dependencies []:
  - @brains/theme-default@0.2.0-alpha.161

## 0.2.0-alpha.160

### Patch Changes

- Updated dependencies []:
  - @brains/theme-default@0.2.0-alpha.160

## 0.2.0-alpha.159

### Patch Changes

- Updated dependencies []:
  - @brains/theme-default@0.2.0-alpha.159

## 0.2.0-alpha.158

### Patch Changes

- Updated dependencies []:
  - @brains/theme-default@0.2.0-alpha.158

## 0.2.0-alpha.157

### Patch Changes

- Updated dependencies []:
  - @brains/theme-default@0.2.0-alpha.157

## 0.2.0-alpha.156

### Patch Changes

- Updated dependencies []:
  - @brains/theme-default@0.2.0-alpha.156

## 0.2.0-alpha.155

### Patch Changes

- Updated dependencies []:
  - @brains/theme-default@0.2.0-alpha.155

## 0.2.0-alpha.154

### Patch Changes

- Updated dependencies []:
  - @brains/theme-default@0.2.0-alpha.154

## 0.2.0-alpha.153

### Patch Changes

- Updated dependencies []:
  - @brains/theme-default@0.2.0-alpha.153

## 0.2.0-alpha.152

### Patch Changes

- Updated dependencies []:
  - @brains/theme-default@0.2.0-alpha.152

## 0.2.0-alpha.151

### Patch Changes

- Updated dependencies []:
  - @brains/theme-default@0.2.0-alpha.151

## 0.2.0-alpha.150

### Patch Changes

- Updated dependencies []:
  - @brains/theme-default@0.2.0-alpha.150

## 0.2.0-alpha.149

### Patch Changes

- Updated dependencies []:
  - @brains/theme-default@0.2.0-alpha.149

## 0.2.0-alpha.148

### Patch Changes

- Updated dependencies []:
  - @brains/theme-default@0.2.0-alpha.148

## 0.2.0-alpha.147

### Patch Changes

- Updated dependencies []:
  - @brains/theme-default@0.2.0-alpha.147

## 0.2.0-alpha.146

### Patch Changes

- Updated dependencies []:
  - @brains/theme-default@0.2.0-alpha.146

## 0.2.0-alpha.145

### Patch Changes

- Updated dependencies []:
  - @brains/theme-default@0.2.0-alpha.145

## 0.2.0-alpha.144

### Patch Changes

- Updated dependencies []:
  - @brains/theme-default@0.2.0-alpha.144

## 0.2.0-alpha.143

### Patch Changes

- Updated dependencies []:
  - @brains/theme-default@0.2.0-alpha.143

## 0.2.0-alpha.142

### Patch Changes

- Updated dependencies []:
  - @brains/theme-default@0.2.0-alpha.142

## 0.2.0-alpha.141

### Patch Changes

- Updated dependencies []:
  - @brains/theme-default@0.2.0-alpha.141

## 0.2.0-alpha.140

### Patch Changes

- Updated dependencies []:
  - @brains/theme-default@0.2.0-alpha.140

## 0.2.0-alpha.139

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.139
  - @brains/theme-default@0.2.0-alpha.139

## 0.2.0-alpha.138

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.138
  - @brains/theme-default@0.2.0-alpha.138

## 0.2.0-alpha.137

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.137
  - @brains/theme-default@0.2.0-alpha.137

## 0.2.0-alpha.136

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.136
  - @brains/theme-default@0.2.0-alpha.136

## 0.2.0-alpha.135

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.135
  - @brains/theme-default@0.2.0-alpha.135

## 0.2.0-alpha.134

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.134
  - @brains/theme-default@0.2.0-alpha.134

## 0.2.0-alpha.133

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.133
  - @brains/theme-default@0.2.0-alpha.133

## 0.2.0-alpha.132

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.132
  - @brains/theme-default@0.2.0-alpha.132

## 0.2.0-alpha.131

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.131
  - @brains/theme-default@0.2.0-alpha.131

## 0.2.0-alpha.130

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.130
  - @brains/theme-default@0.2.0-alpha.130

## 0.2.0-alpha.129

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.129
  - @brains/theme-default@0.2.0-alpha.129

## 0.2.0-alpha.128

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.128
  - @brains/theme-default@0.2.0-alpha.128

## 0.2.0-alpha.127

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.127
  - @brains/theme-default@0.2.0-alpha.127

## 0.2.0-alpha.126

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.126
  - @brains/theme-default@0.2.0-alpha.126

## 0.2.0-alpha.125

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.125
  - @brains/theme-default@0.2.0-alpha.125

## 0.2.0-alpha.124

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.124
  - @brains/theme-default@0.2.0-alpha.124

## 0.2.0-alpha.123

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.123
  - @brains/theme-default@0.2.0-alpha.123

## 0.2.0-alpha.122

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.122
  - @brains/theme-default@0.2.0-alpha.122

## 0.2.0-alpha.121

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.121
  - @brains/theme-default@0.2.0-alpha.121

## 0.2.0-alpha.120

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.120
  - @brains/theme-default@0.2.0-alpha.120

## 0.2.0-alpha.119

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.119
  - @brains/theme-default@0.2.0-alpha.119

## 0.2.0-alpha.118

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.118
  - @brains/theme-default@0.2.0-alpha.118

## 0.2.0-alpha.117

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.117
  - @brains/theme-default@0.2.0-alpha.117

## 0.2.0-alpha.116

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.116
  - @brains/theme-default@0.2.0-alpha.116

## 0.2.0-alpha.115

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.115
  - @brains/theme-default@0.2.0-alpha.115

## 0.2.0-alpha.114

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.114
  - @brains/theme-default@0.2.0-alpha.114

## 0.2.0-alpha.113

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.113
  - @brains/theme-default@0.2.0-alpha.113

## 0.2.0-alpha.112

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.112
  - @brains/theme-default@0.2.0-alpha.112

## 0.2.0-alpha.111

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.111
  - @brains/theme-default@0.2.0-alpha.111

## 0.2.0-alpha.110

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.110
  - @brains/theme-default@0.2.0-alpha.110

## 0.2.0-alpha.109

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.109
  - @brains/theme-default@0.2.0-alpha.109

## 0.2.0-alpha.108

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.108
  - @brains/theme-default@0.2.0-alpha.108

## 0.2.0-alpha.107

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.107
  - @brains/theme-default@0.2.0-alpha.107

## 0.2.0-alpha.106

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.106
  - @brains/theme-default@0.2.0-alpha.106

## 0.2.0-alpha.105

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.105
  - @brains/theme-default@0.2.0-alpha.105

## 0.2.0-alpha.104

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.104
  - @brains/theme-default@0.2.0-alpha.104

## 0.2.0-alpha.103

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.103
  - @brains/theme-default@0.2.0-alpha.103

## 0.2.0-alpha.102

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.102
  - @brains/theme-default@0.2.0-alpha.102

## 0.2.0-alpha.101

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.101
  - @brains/theme-default@0.2.0-alpha.101

## 0.2.0-alpha.100

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.100
  - @brains/theme-default@0.2.0-alpha.100

## 0.2.0-alpha.99

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.99
  - @brains/theme-default@0.2.0-alpha.99

## 0.2.0-alpha.98

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.98
  - @brains/theme-default@0.2.0-alpha.98

## 0.2.0-alpha.97

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.97
  - @brains/theme-default@0.2.0-alpha.97

## 0.2.0-alpha.96

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.96
  - @brains/theme-default@0.2.0-alpha.96

## 0.2.0-alpha.95

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.95
  - @brains/theme-default@0.2.0-alpha.95

## 0.2.0-alpha.94

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.94
  - @brains/theme-default@0.2.0-alpha.94

## 0.2.0-alpha.93

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.93
  - @brains/theme-default@0.2.0-alpha.93

## 0.2.0-alpha.92

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.92
  - @brains/theme-default@0.2.0-alpha.92

## 0.2.0-alpha.91

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.91
  - @brains/theme-default@0.2.0-alpha.91

## 0.2.0-alpha.90

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.90
  - @brains/theme-default@0.2.0-alpha.90

## 0.2.0-alpha.89

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.89
  - @brains/theme-default@0.2.0-alpha.89

## 0.2.0-alpha.88

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.88
  - @brains/theme-default@0.2.0-alpha.88

## 0.2.0-alpha.87

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.87
  - @brains/theme-default@0.2.0-alpha.87

## 0.2.0-alpha.86

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.86
  - @brains/theme-default@0.2.0-alpha.86

## 0.2.0-alpha.85

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.85
  - @brains/theme-default@0.2.0-alpha.85

## 0.2.0-alpha.84

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.84
  - @brains/theme-default@0.2.0-alpha.84

## 0.2.0-alpha.83

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.83
  - @brains/theme-default@0.2.0-alpha.83

## 0.2.0-alpha.82

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.82
  - @brains/theme-default@0.2.0-alpha.82

## 0.2.0-alpha.81

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.81
  - @brains/theme-default@0.2.0-alpha.81

## 0.2.0-alpha.80

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.80
  - @brains/theme-default@0.2.0-alpha.80

## 0.2.0-alpha.79

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.79
  - @brains/theme-default@0.2.0-alpha.79

## 0.2.0-alpha.78

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.78
  - @brains/theme-default@0.2.0-alpha.78

## 0.2.0-alpha.77

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.77
  - @brains/theme-default@0.2.0-alpha.77

## 0.2.0-alpha.76

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.76
  - @brains/theme-default@0.2.0-alpha.76

## 0.2.0-alpha.75

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.75
  - @brains/theme-default@0.2.0-alpha.75

## 0.2.0-alpha.74

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.74
  - @brains/theme-default@0.2.0-alpha.74

## 0.2.0-alpha.73

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.73
  - @brains/theme-default@0.2.0-alpha.73

## 0.2.0-alpha.72

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.72
  - @brains/theme-default@0.2.0-alpha.72

## 0.2.0-alpha.71

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.71
  - @brains/theme-default@0.2.0-alpha.71

## 0.2.0-alpha.70

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.70
  - @brains/theme-default@0.2.0-alpha.70

## 0.2.0-alpha.69

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.69
  - @brains/theme-default@0.2.0-alpha.69

## 0.2.0-alpha.68

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.68
  - @brains/theme-default@0.2.0-alpha.68

## 0.2.0-alpha.67

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.67
  - @brains/theme-default@0.2.0-alpha.67

## 0.2.0-alpha.66

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.66
  - @brains/theme-default@0.2.0-alpha.66

## 0.2.0-alpha.65

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.65
  - @brains/theme-default@0.2.0-alpha.65

## 0.2.0-alpha.64

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.64
  - @brains/theme-default@0.2.0-alpha.64

## 0.2.0-alpha.63

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.63
  - @brains/theme-default@0.2.0-alpha.63

## 0.2.0-alpha.62

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.62
  - @brains/theme-default@0.2.0-alpha.62

## 0.2.0-alpha.61

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.61
  - @brains/theme-default@0.2.0-alpha.61

## 0.2.0-alpha.60

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.60
  - @brains/theme-default@0.2.0-alpha.60

## 0.2.0-alpha.59

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.59
  - @brains/theme-default@0.2.0-alpha.59

## 0.2.0-alpha.58

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.58
  - @brains/theme-default@0.2.0-alpha.58

## 0.2.0-alpha.57

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.57
  - @brains/theme-default@0.2.0-alpha.57

## 0.2.0-alpha.56

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.56
  - @brains/theme-default@0.2.0-alpha.56

## 0.2.0-alpha.55

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.55
  - @brains/theme-default@0.2.0-alpha.55

## 0.2.0-alpha.54

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.54
  - @brains/theme-default@0.2.0-alpha.54

## 0.2.0-alpha.53

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.53
  - @brains/theme-default@0.2.0-alpha.53

## 0.2.0-alpha.52

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.52
  - @brains/theme-default@0.2.0-alpha.52

## 0.2.0-alpha.51

### Patch Changes

- [`2988101`](https://github.com/rizom-ai/brains/commit/29881019994e060d8ae18d73586d98014bba1d66) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Tighten typography and editorial layout on the professional site to match the rizom-aligned mock. Load Fraunces with the SOFT axis range (was inert), introduce `--color-rule` / `--color-rule-strong` / `--color-accent-soft` / `--color-bg-deep` tokens and matching utilities, refine the light palette toward the mock's warmer cream, and wire `.hero-bg-pattern` / `.cta-bg-pattern` / `.section-divider` / `.section-rule` to actual CSS rules. UI library updates: 3-column header (wordmark | nav | toggle), `.nav-link` utility, single-moon ThemeToggle, editorial entry styling with hover→accent + 1px rule separators, mono pill CTA button, and a footer wordmark size override. Drop the unused `--font-serif` token + `.font-serif` utility.

- Updated dependencies [[`2988101`](https://github.com/rizom-ai/brains/commit/29881019994e060d8ae18d73586d98014bba1d66)]:
  - @brains/theme-default@0.2.0-alpha.51
  - @brains/theme-base@0.2.0-alpha.51

## 0.2.0-alpha.50

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.50
  - @brains/theme-default@0.2.0-alpha.50

## 0.2.0-alpha.49

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.49
  - @brains/theme-default@0.2.0-alpha.49

## 0.2.0-alpha.48

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.48
  - @brains/theme-default@0.2.0-alpha.48

## 0.2.0-alpha.47

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.47
  - @brains/theme-default@0.2.0-alpha.47

## 0.2.0-alpha.46

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.46
  - @brains/theme-default@0.2.0-alpha.46

## 0.2.0-alpha.45

### Patch Changes

- [`823e2cb`](https://github.com/rizom-ai/brains/commit/823e2cba7631f4e10dfb00d9e6cd5d351f146907) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Redesign the personal site template with an editorial homepage/about layout, semantic theme colors, preserved post cover cards, sticky-footer CTA sections, and markdown italic tagline accents. Update the rover default test app to use the personal site template.

  Rework the default theme into a simplified Rizom-inspired editorial base and layer the full Rizom brand theme on top of it. Add shared theme-base support for font utilities, dark-surface text, sticky-footer body hygiene, and reusable hero/CTA decoration hooks.

- Updated dependencies [[`823e2cb`](https://github.com/rizom-ai/brains/commit/823e2cba7631f4e10dfb00d9e6cd5d351f146907)]:
  - @brains/theme-base@0.2.0-alpha.45
  - @brains/theme-default@0.2.0-alpha.45

## 0.2.0-alpha.44

### Patch Changes

- Fix `font-display` weight regression caused by arbitrary `font-variation-settings` overrides.

  The previous attempt bound `font-variation-settings: "wght" 520` to the `font-display`
  token via `--font-display--font-variation-settings`. That works in isolation, but
  arbitrary call-site utilities like `[font-variation-settings:'opsz'_96]` (used in
  `Wordmark`, `Ecosystem`, etc.) replace the entire property — dropping the wght axis
  and letting the rendered weight fall back to whatever `font-weight` class was on the
  element (often `font-normal` → 400).

  Switched to a `@utility font-display { font-family: var(--font-display); font-weight: 520; }`
  override. CSS `font-weight` propagates to the wght axis natively for variable fonts and
  survives partial-axis overrides via `font-variation-settings`. Sections that need a
  different weight still pin it via `font-bold`, `font-[380]`, etc.

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.44

## 0.2.0-alpha.43

### Patch Changes

- Unify Fraunces display weight across the rizom site family via the central theme.

  `@brains/theme-rizom` now binds `font-variation-settings: "wght" 520` to the
  `--font-display` token (Tailwind v4's `--font-{name}--font-variation-settings`
  modifier syntax). Every `font-display` utility in every consuming site (rizom.ai,
  rizom.foundation, rizom.work) inherits the same display weight automatically,
  removing the per-site `font-normal`/`font-bold`/`font-[520]` drift that built up
  during early-alpha iteration. Sites can still override locally for pull-quote
  treatments via `[font-variation-settings:'wght'_380]`.

  Also drops the `ProductCard` / `ProductIllustration` exports from `@rizom/ui`
  (and the matching re-exports from `@brains/site-rizom`). The product-card
  treatment turned out to be rizom.ai-specific in both layout and tone, so the
  component now lives locally inside the rizom.ai repo. Other sites in the
  ecosystem don't render product cards.

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.43

## 0.2.0-alpha.42

### Patch Changes

- [`2d49d3e`](https://github.com/rizom-ai/brains/commit/2d49d3e2350e9f46b76cc056f0ee730e6215cd4d) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add a light-mode value for `--color-accent-bright` so the rizom.ai role color in `Ecosystem` cards (and any other consumer of the bright golden amber) keeps enough contrast on the paper background. Maps to `--palette-amber` in light mode, preserving the "ai is the brighter amber than work" relationship while staying readable.

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.42

## 0.2.0-alpha.41

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.41

## 0.2.0-alpha.40

### Patch Changes

- [`ff201d9`](https://github.com/rizom-ai/brains/commit/ff201d995bc5b52229e2fb81dfe25d7eb02d8d97) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Unify the rizom-family type system and lift the ecosystem section into shared UI.
  - `@brains/theme-rizom`: Default typography at `:root` is now Fraunces (display), Barlow (body, nav), and JetBrains Mono (label, mono). Profile selectors (`product`, `editorial`, `studio`) keep their accent + secondary colors but no longer override fonts. Adds `--palette-amber-bright` (#f3c14f) and `--color-accent-bright` token (with matching `text-accent-bright` Tailwind utility) for the brighter golden amber used to differentiate sibling sites in ecosystem treatments.
  - `@rizom/ui`: New `Wordmark` component renders the `rizom.<suffix>` mark in Fraunces with an italic muted suffix and a per-suffix dot color (work=accent, foundation=secondary, ai=accent-bright). `Header` and `Footer` now use `Wordmark` instead of inline spans. New `Ecosystem` component implements the typographic 3-up layout (per-suffix top border, role line, tagline, link/here state) and uses `Wordmark` per card.

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.40

## 0.2.0-alpha.39

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.39

## 0.2.0-alpha.38

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.38

## 0.2.0-alpha.37

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.37

## 0.2.0-alpha.36

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.36

## 0.2.0-alpha.35

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.35

## 0.2.0-alpha.34

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.34

## 0.2.0-alpha.33

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.33

## 0.2.0-alpha.32

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.32

## 0.2.0-alpha.31

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.31

## 0.2.0-alpha.30

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.30

## 0.2.0-alpha.29

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.29

## 0.2.0-alpha.28

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.28

## 0.2.0-alpha.27

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.27

## 0.2.0-alpha.26

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.26

## 0.2.0-alpha.25

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.25

## 0.2.0-alpha.24

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.24

## 0.2.0-alpha.23

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.23

## 0.2.0-alpha.22

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.22

## 0.2.0-alpha.21

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.21

## 0.2.0-alpha.20

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.20

## 0.2.0-alpha.19

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.19

## 0.2.0-alpha.18

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.18

## 0.2.0-alpha.17

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.17

## 0.2.0-alpha.16

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.16

## 0.2.0-alpha.15

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.15

## 0.2.0-alpha.14

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.14

## 0.2.0-alpha.13

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.13

## 0.2.0-alpha.12

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.12

## 0.2.0-alpha.11

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.11

## 0.2.0-alpha.10

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.10

## 0.2.0-alpha.9

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.9

## 0.2.0-alpha.8

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.8

## 0.2.0-alpha.7

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.7

## 0.2.0-alpha.6

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.6

## 0.2.0-alpha.5

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.5

## 0.2.0-alpha.4

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.4

## 0.2.0-alpha.3

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.3

## 0.2.0-alpha.2

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.2

## 0.2.0-alpha.1

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@0.2.0-alpha.1

## 1.0.1-alpha.17

### Patch Changes

- Updated dependencies []:
  - @brains/theme-base@1.0.1-alpha.17
