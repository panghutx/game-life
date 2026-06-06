const app = getApp()

// 今日贴士
const tips = [
  '坚持就是胜利，每一天都在变好',
  '今天的努力，明天的收获',
  '完成一个小目标，就是进步',
  '别让"明天再说"偷走你的梦想',
  '每颗种子都需要时间成长',
  '今天的坚持，是未来的底气',
  '不怕慢，就怕站',
  '每一次浇水，都是对自己的承诺',
  '习惯的力量在于重复',
  '你比想象中更强大'
]

// 天气列表
const weathers = ['☀️', '⛅', '🌤️', '🌈', '🌙']

Page({
  data: {
    userInfo: {
      nickname: '农夫',
      title: '农夫学徒',
      level: 1,
      xp: 0,
      gold: 0
    },
    xpProgress: 0,
    lands: [],
    isLoading: true,
    tip: '点击空地播种你的第一个目标吧~',
    todayWaterCount: 0,
    readyCount: 0,
    pendingCount: 0,
    weather: weathers[Math.floor(Math.random() * weathers.length)],
    dailyTip: tips[Math.floor(Math.random() * tips.length)],
    showLoginBtn: false,
    showHelpBadge: false,
    showHelpModal: false
  },

  onLoad() {
    // 检查是否看过帮助
    const hasSeenHelp = wx.getStorageSync('hasSeenHelp')
    this.setData({ showHelpBadge: !hasSeenHelp })

    if (!app.globalData.hasLogin) {
      this.setData({ showLoginBtn: true, isLoading: false })
    } else {
      this.loadData()
    }
  },

  onShow() {
    if (app.globalData.hasLogin) {
      this.loadData()
    }
  },

  async onLogin() {
    try {
      wx.showLoading({ title: '登录中...' })
      await app.doLogin()
      this.setData({ showLoginBtn: false })
      this.loadData()
    } catch (e) {
      wx.showToast({ title: '登录失败，请重试', icon: 'none' })
    } finally {
      wx.hideLoading()
    }
  },

  onToggleMusic() {
    const app = getApp()
    app.toggleMusic()
    this.setData({ isMusicPlaying: app.globalData.isMusicPlaying })
  },

  async loadData() {
    if (!app.globalData.openid) return

    try {
      this.setData({ isLoading: true })

      // 加载用户信息
      const userRes = await wx.cloud.callFunction({
        name: 'user',
        data: { action: 'get' }
      })

      const user = userRes.result

      // 处理用户不存在的情况（首次登录刚创建）
      if (!user) {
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
          xpProgress: 0
        })
        await this.loadCrops(3)
        return
      }

      const landCount = user.land_count || 3
      const xpForNextLevel = user.level * 100
      const xpProgress = Math.round((user.xp / xpForNextLevel) * 100)

      this.setData({
        userInfo: {
          nickname: user.nickname,
          title: user.title || '农夫学徒',
          level: user.level,
          xp: user.xp,
          gold: user.gold,
          avatar: user.avatar || ''
        },
        xpProgress
      })

      // 加载作物列表
      await this.loadCrops(landCount)
    } catch (e) {
      console.error('加载数据失败', e)
    } finally {
      this.setData({ isLoading: false })
    }
  },

  async loadCrops(landCount) {
    if (!landCount) {
      landCount = this.data.lands.length || 3
    }

    try {
      const cropRes = await wx.cloud.callFunction({
        name: 'crop',
        data: { action: 'list' }
      })

      console.log('loadCrops 返回:', cropRes.result)

      const crops = cropRes.result || []

      // 初始化空土地数组
      let lands = Array(landCount).fill(null)

      // 填充作物到土地
      crops.slice(0, landCount).forEach((crop, index) => {
        lands[index] = crop
      })

      // 计算今日状态
      const today = new Date().toDateString()
      const todayWaterCount = crops.filter(c => {
        if (!c.last_water) return false
        return new Date(c.last_water).toDateString() === today
      }).length

      const readyCount = crops.filter(c => c.status === 'ready').length
      const pendingCount = crops.filter(c => c.status !== 'ready' && c.status !== 'harvested').length

      this.setData({
        lands,
        todayWaterCount,
        readyCount,
        pendingCount
      })
      this.updateTip()
    } catch (e) {
      console.error('加载数据失败', e)
    } finally {
      this.setData({ isLoading: false })
    }
  },

  async loadCrops(landCount) {
    console.log('loadCrops called, landCount:', landCount)
    try {
      const cropRes = await wx.cloud.callFunction({
        name: 'crop',
        data: { action: 'list' }
      })

      console.log('loadCrops result:', cropRes.result)

      const crops = cropRes.result || []

      // 初始化空土地数组
      let lands = Array(landCount || 3).fill(null)

      // 填充作物到土地
      crops.slice(0, landCount || 3).forEach((crop, index) => {
        lands[index] = crop
      })

      // 计算今日状态
      const today = new Date().toDateString()
      const todayWaterCount = crops.filter(c => {
        if (!c.last_water) return false
        return new Date(c.last_water).toDateString() === today
      }).length

      const readyCount = crops.filter(c => c.status === 'ready').length
      const pendingCount = crops.filter(c => c.status !== 'ready' && c.status !== 'harvested').length

      this.setData({
        lands,
        todayWaterCount,
        readyCount,
        pendingCount
      })
      this.updateTip()
    } catch (e) {
      console.error('loadCrops error:', e)
    }
  },

  updateTip() {
    const crops = this.data.lands.filter(l => l !== null)
    if (crops.length === 0) {
      this.setData({ tip: '点击空地播种你的第一个目标吧~' })
    } else {
      const ready = crops.filter(c => c.status === 'ready')
      const needsWater = crops.filter(c => c.status !== 'ready' && c.status !== 'seed')

      if (ready.length > 0) {
        this.setData({ tip: `有 ${ready.length} 颗作物成熟了，快去收获吧！` })
      } else if (needsWater.length > 0) {
        this.setData({ tip: '今天记得给作物浇水哦~' })
      } else {
        this.setData({ tip: '作物需要时间成长，坚持就是胜利！' })
      }
    }
  },

  onPlant(e) {
    const { index } = e.detail
    wx.navigateTo({
      url: `/pages/plant/index?index=${index}`
    })
  },

  async onWater(e) {
    const { index, cropId } = e.detail
    const lands = this.data.lands
    if (!lands || index < 0 || index >= lands.length) return
    const crop = lands[index]
    if (!crop || !crop._id) return

    try {
      const res = await wx.cloud.callFunction({
        name: 'crop',
        data: { action: 'water', data: { cropId } }
      })

      if (res.result.success) {
        // 检查是否从干旱恢复
        if (res.result.isRecovered) {
          wx.showToast({
            title: '土地已恢复！',
            icon: 'success'
          })
        } else {
          wx.showToast({
            title: '浇水成功！',
            icon: 'success'
          })
        }
        // 构建新的作物对象
        const newCrop = {
          ...crop,
          water_count: res.result.waterCount,
          status: res.result.status,
          last_water: new Date()
        }
        const newLands = lands.map((l, i) => i === index ? newCrop : l)
        this.setData({ lands: newLands })
      } else {
        wx.showToast({
          title: res.result.message || '浇水失败',
          icon: 'none'
        })
        // 如果是干旱状态，更新UI显示干旱
        if (res.result.isDry) {
          const newCrop = { ...crop, status: 'dry' }
          const newLands = lands.map((l, i) => i === index ? newCrop : l)
          this.setData({ lands: newLands })
        }
      }
    } catch (e) {
      console.error('浇水失败', e)
      wx.showToast({ title: '浇水失败', icon: 'none' })
    }
  },

  async onHarvest(e) {
    const { index, cropId } = e.detail

    try {
      const res = await wx.cloud.callFunction({
        name: 'crop',
        data: { action: 'harvest', data: { cropId } }
      })

      if (res.result.success) {
        const { reward } = res.result
        wx.showToast({
          title: `收获 +${reward.xp}XP +${reward.gold}金币`,
          icon: 'success',
          duration: 2000
        })

        // 更新用户数据
        await wx.cloud.callFunction({
          name: 'user',
          data: {
            action: 'update',
            data: { xp: reward.xp, gold: reward.gold }
          }
        })

        await this.loadCrops()
        await this.loadData()
      } else {
        wx.showToast({
          title: res.result.message || '收获失败',
          icon: 'none'
        })
      }
    } catch (e) {
      console.error('收获失败', e)
      wx.showToast({ title: '收获失败', icon: 'none' })
    }
  },

  onShowHelp() {
    this.setData({ showHelpModal: true, showHelpBadge: false })
    wx.setStorageSync('hasSeenHelp', true)
  },

  goToVisitors() {
    wx.navigateTo({ url: '/pages/visitors/index' })
  },

  onCloseHelp() {
    this.setData({ showHelpModal: false })
  },

  stopProp() {},

  onShareAppMessage() {
    return {
      title: '我的农场 - 养成好习惯',
      path: '/pages/index/index'
    }
  }
})
