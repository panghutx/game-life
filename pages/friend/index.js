const app = getApp()

Page({
  data: {
    myCode: '',
    inputCode: '',
    friends: [],
    requests: []
  },

  onLoad() {
    this.loadData()
  },

  onShow() {
    this.loadData()
  },

  async loadData() {
    try {
      // 获取我的邀请码
      const codeRes = await wx.cloud.callFunction({
        name: 'friend',
        data: { action: 'getCode' }
      })
      this.setData({ myCode: codeRes.result.code || '' })

      // 获取好友列表
      const listRes = await wx.cloud.callFunction({
        name: 'friend',
        data: { action: 'list' }
      })
      this.setData({ friends: listRes.result.friends || [] })

      // 获取待处理的好友申请
      const pendingRes = await wx.cloud.callFunction({
        name: 'friend',
        data: { action: 'getPending' }
      })
      this.setData({ requests: pendingRes.result.requests || [] })
    } catch (e) {
      console.error('加载失败', e)
    }
  },

  onCodeInput(e) {
    this.setData({ inputCode: e.detail.value.toUpperCase() })
  },

  async onAddFriend() {
    const code = this.data.inputCode.trim()
    if (!code) {
      wx.showToast({ title: '请输入邀请码', icon: 'none' })
      return
    }

    try {
      const res = await wx.cloud.callFunction({
        name: 'friend',
        data: { action: 'add', data: { code } }
      })

      if (res.result.success) {
        wx.showToast({ title: res.result.message, icon: 'success' })
        this.setData({ inputCode: '' })
      } else {
        wx.showToast({ title: res.result.message, icon: 'none' })
      }
    } catch (e) {
      wx.showToast({ title: '添加失败', icon: 'none' })
    }
  },

  async onAccept(e) {
    const { id } = e.currentTarget.dataset
    try {
      const res = await wx.cloud.callFunction({
        name: 'friend',
        data: { action: 'accept', data: { requestId: id } }
      })

      if (res.result.success) {
        wx.showToast({ title: '已添加好友', icon: 'success' })
        this.loadData()
      } else {
        wx.showToast({ title: res.result.message, icon: 'none' })
      }
    } catch (e) {
      wx.showToast({ title: '操作失败', icon: 'none' })
    }
  },

  async onReject(e) {
    const { id } = e.currentTarget.dataset
    try {
      await wx.cloud.callFunction({
        name: 'friend',
        data: { action: 'reject', data: { requestId: id } }
      })
      wx.showToast({ title: '已拒绝', icon: 'none' })
      this.loadData()
    } catch (e) {
      wx.showToast({ title: '操作失败', icon: 'none' })
    }
  },

  onVisitFriend(e) {
    const { openid } = e.currentTarget.dataset
    wx.navigateTo({
      url: `/pages/friendfarm/index?openid=${openid}`
    })
  },

  onShareCode() {
    const shareText = `我在玩「种个目标」农场游戏，快来一起养成好习惯！\n我的邀请码：${this.data.myCode}\n复制邀请码去添加我为好友吧~`
    wx.setClipboardData({
      data: shareText,
      success: () => {
        wx.showToast({ title: '邀请内容已复制', icon: 'success' })
      }
    })
  },

  onShareAppMessage() {
    return {
      title: '我的农场 - 养成好习惯',
      path: '/pages/index/index'
    }
  }
})
