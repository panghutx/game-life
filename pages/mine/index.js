const app = getApp()

Page({
  data: {
    userInfo: {
      nickname: '农夫',
      title: '农夫学徒',
      level: 1,
      xp: 0,
      gold: 0
    },
    xpForNextLevel: 100,
    xpProgress: 0,
    xpRemaining: 100,
    stats: {
      totalCrops: 0,
      totalHarvest: 0,
      totalGold: 0,
      maxStreak: 0
    },
    titles: [
      { icon: '🌱', name: '初次播种', unlocked: false },
      { icon: '⭐', name: '坚持之星', unlocked: false },
      { icon: '🌻', name: '习惯大师', unlocked: false },
      { icon: '🎯', name: '目标猎人', unlocked: false },
      { icon: '🏆', name: '收获达人', unlocked: false },
      { icon: '👑', name: '传奇农场主', unlocked: false }
    ],
    showNicknameModal: false,
    showTitleModal: false,
    taskList: [],
    tempNickname: '',
    selectableTitles: []
  },

  onLoad() {
    this.loadData()
  },

  onShow() {
    this.loadData()
  },

  async loadData() {
    if (!app.globalData.openid) return

    try {
      // 加载用户信息
      const userRes = await wx.cloud.callFunction({
        name: 'user',
        data: { action: 'get' }
      })

      const user = userRes.result

      // 如果用户存在，使用数据库中的信息
      if (user) {
        const xpForNextLevel = user.level * 100
        const xpProgress = Math.round((user.xp / xpForNextLevel) * 100)
        const xpRemaining = xpForNextLevel - user.xp

        this.setData({
          userInfo: {
            nickname: user.nickname,
            title: user.title || '农夫学徒',
            level: user.level,
            xp: user.xp,
            gold: user.gold,
            avatar: user.avatar || ''
          },
          xpForNextLevel,
          xpProgress,
          xpRemaining,
          stats: {
            totalCrops: user.total_crops || 0,
            totalHarvest: user.total_harvest || 0,
            totalGold: user.total_gold || 0,
            maxStreak: user.max_streak || 0
          }
        })

        // 解锁称号
        this.unlockTitles(user)
      } else {
        // 用户不存在（首次登录），使用微信授权的信息
        const globalUserInfo = app.globalData.userInfo || {}
        this.setData({
          userInfo: {
            nickname: globalUserInfo.nickName || '农夫',
            title: '农夫学徒',
            level: 1,
            xp: 0,
            gold: 0,
            avatar: globalUserInfo.avatarUrl || ''
          },
          xpForNextLevel: 100,
          xpProgress: 0,
          xpRemaining: 100,
          stats: {
            totalCrops: 0,
            totalHarvest: 0,
            totalGold: 0,
            maxStreak: 0
          }
        })
      }

      // 加载任务列表
      await this.loadTaskList()
    } catch (e) {
      console.error('加载数据失败', e)
    }
  },

  async loadTaskList() {
    try {
      const res = await wx.cloud.callFunction({
        name: 'crop',
        data: { action: 'getAll' }
      })
      this.setData({ taskList: res.result || [] })
    } catch (e) {
      console.error('加载任务列表失败', e)
    }
  },

  changeAvatar() {
    wx.chooseImage({
      count: 1,
      sizeType: ['compressed'],
      sourceType: ['album', 'camera'],
      success: async (res) => {
        const tempFilePath = res.tempFilePaths[0]

        // 上传到云存储
        try {
          const uploadRes = await wx.cloud.uploadFile({
            cloudPath: `avatars/${app.globalData.openid}.png`,
            filePath: tempFilePath
          })

          const avatarUrl = uploadRes.fileID

          // 更新用户头像
          await wx.cloud.callFunction({
            name: 'user',
            data: {
              action: 'update',
              data: { avatar: avatarUrl }
            }
          })

          this.setData({
            'userInfo.avatar': avatarUrl
          })

          wx.showToast({ title: '头像更新成功', icon: 'success' })
        } catch (e) {
          console.error('上传头像失败', e)
          wx.showToast({ title: '更换失败', icon: 'none' })
        }
      }
    })
  },

  editNickname() {
    this.setData({
      showNicknameModal: true,
      tempNickname: this.data.userInfo.nickname
    })
  },

  onNicknameInput(e) {
    this.setData({ tempNickname: e.detail.value })
  },

  async confirmNickname() {
    const nickname = this.data.tempNickname.trim()
    if (!nickname) {
      wx.showToast({ title: '昵称不能为空', icon: 'none' })
      return
    }

    try {
      await wx.cloud.callFunction({
        name: 'user',
        data: {
          action: 'update',
          data: { nickname }
        }
      })

      this.setData({
        'userInfo.nickname': nickname,
        showNicknameModal: false
      })

      wx.showToast({ title: '昵称修改成功', icon: 'success' })
    } catch (e) {
      console.error('修改昵称失败', e)
      wx.showToast({ title: '修改失败', icon: 'none' })
    }
  },

  selectTitle() {
    const unlockedTitles = this.data.titles.filter(t => t.unlocked)
    this.setData({
      showTitleModal: true,
      selectableTitles: unlockedTitles
    })
  },

  async confirmTitle(e) {
    const title = e.currentTarget.dataset.title

    try {
      await wx.cloud.callFunction({
        name: 'user',
        data: {
          action: 'update',
          data: { title }
        }
      })

      this.setData({
        'userInfo.title': title,
        showTitleModal: false
      })

      wx.showToast({ title: '称号更换成功', icon: 'success' })
    } catch (e) {
      console.error('更换称号失败', e)
      wx.showToast({ title: '更换失败', icon: 'none' })
    }
  },

  closeModal() {
    this.setData({
      showNicknameModal: false,
      showTitleModal: false
    })
  },

  goToVisitors() {
    wx.navigateTo({ url: '/pages/visitors/index' })
  },

  stopProp() {},

  onLogout() {
    wx.showModal({
      title: '注销账号',
      content: '确定要注销账号吗？所有数据将被永久删除，且无法恢复。',
      confirmColor: '#ff4d4f',
      success: async (res) => {
        if (res.confirm) {
          try {
            wx.showLoading({ title: '注销中...' })
            const result = await wx.cloud.callFunction({
              name: 'login',
              data: { action: 'deleteAccount' }
            })
            console.log('注销结果:', result)

            // 清除本地存储
            wx.clearStorageSync()

            // 重置全局状态
            app.globalData.openid = null
            app.globalData.hasLogin = false
            app.globalData.userInfo = null

            wx.hideLoading()
            wx.showToast({ title: '已注销', icon: 'success' })

            // 跳转到首页重新登录
            setTimeout(() => {
              wx.reLaunch({ url: '/pages/index/index' })
            }, 1500)
          } catch (e) {
            wx.hideLoading()
            console.error('注销失败', e)
            wx.showToast({ title: '注销失败', icon: 'none' })
          }
        }
      }
    })
  },

  unlockTitles(user) {
    const titles = [...this.data.titles]

    if (user.level >= 1) {
      titles[0].unlocked = true // 初次播种
    }
    if (user.xp >= 100) {
      titles[1].unlocked = true // 坚持之星
    }
    if (user.level >= 10) {
      titles[2].unlocked = true // 习惯大师
    }
    if (user.gold >= 50) {
      titles[3].unlocked = true // 目标猎人
    }
    if (user.xp >= 500) {
      titles[4].unlocked = true // 收获达人
    }
    if (user.level >= 30) {
      titles[5].unlocked = true // 传奇农场主
    }

    this.setData({ titles })
  },

  onShareAppMessage() {
    return {
      title: '我的农场 - 养成好习惯',
      path: '/pages/index/index'
    }
  }
})
