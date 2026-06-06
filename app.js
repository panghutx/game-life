// app.js

App({
  globalData: {
    openid: null,
    userInfo: null,
    hasLogin: false
  },

  onLaunch() {
    if (!wx.cloud) {
      console.error('请使用 2.2.3 或以上的基础库以使用云能力')
    } else {
      wx.cloud.init({
        env: 'cloud1-0g6o68fm47c88066',
        traceUser: true,
      })
    }
    this.checkLogin()
  },

  checkLogin() {
    const openid = wx.getStorageSync('openid')
    if (openid) {
      this.globalData.openid = openid
      this.globalData.hasLogin = true
    }
  },

  async doLogin() {
    // 先获取用户授权获取昵称和头像
    const profileRes = await new Promise((resolve, reject) => {
      wx.getUserProfile({
        desc: '用于完善用户资料',
        success: resolve,
        fail: reject
      })
    })

    const userInfo = profileRes.userInfo
    const { nickName, avatarUrl } = userInfo

    // 调用登录云函数，传入昵称和头像
    return new Promise((resolve, reject) => {
      wx.cloud.callFunction({
        name: 'login',
        data: { nickName, avatarUrl },
        success: res => {
          const openid = res.result.openid
          this.globalData.openid = openid
          this.globalData.hasLogin = true
          this.globalData.userInfo = { nickName, avatarUrl }
          wx.setStorageSync('openid', openid)
          resolve(openid)
        },
        fail: err => {
          reject(err)
        }
      })
    })
  }
})
