const app = getApp()

Page({
  data: {
    friendOpenid: '',
    friendInfo: {},
    lands: [],
    canHelpWater: false,
    statusMap: {
      seed: '刚种下',
      sprout: '发芽啦',
      seedling: '小苗苗',
      flower: '开花咯',
      ready: '成熟!',
      dry: '干旱!'
    },
    Math: Math
  },

  onLoad(options) {
    console.log('friendfarm onLoad, options:', options)
    if (options.openid) {
      this.setData({ friendOpenid: options.openid })
      this.loadData()
      // 调用visit记录访客
      this.recordVisit(options.openid)
    }
  },

  async recordVisit(openid) {
    try {
      const res = await wx.cloud.callFunction({
        name: 'friend',
        data: { action: 'visit', targetOpenid: openid }
      })
      console.log('visit result:', res.result)
    } catch (e) {
      console.error('visit error:', e)
    }
  },

  async loadData() {
    try {
      // 获取好友信息
      const userRes = await wx.cloud.callFunction({
        name: 'user',
        data: { action: 'getByOpenid', openid: this.data.friendOpenid }
      })

      if (userRes.result) {
        this.setData({ friendInfo: userRes.result })
      }

      // 获取好友作物
      const cropRes = await wx.cloud.callFunction({
        name: 'crop',
        data: { action: 'getByOpenid', openid: this.data.friendOpenid }
      })

      const crops = cropRes.result || []
      const landCount = userRes.result?.land_count || 3
      const lands = Array(landCount).fill(null)
      crops.slice(0, landCount).forEach((crop, index) => {
        lands[index] = crop
      })
      this.setData({ lands })

      // 检查今天是否帮好友浇过水
      const helpRes = await wx.cloud.callFunction({
        name: 'friend',
        data: { action: 'checkHelp', targetOpenid: this.data.friendOpenid }
      })
      console.log('canHelpWater result:', helpRes.result)
      this.setData({ canHelpWater: !helpRes.result?.helpedToday })

    } catch (e) {
      console.error('加载失败', e)
    }
  },

  async onHelpWaterSingle(e) {
    if (!this.data.canHelpWater) {
      wx.showToast({ title: '今天已经帮好友浇过水了~', icon: 'none' })
      return
    }

    const { cropid } = e.currentTarget.dataset
    const index = e.currentTarget.dataset.index

    try {
      const res = await wx.cloud.callFunction({
        name: 'friend',
        data: { action: 'helpWaterSingle', data: { targetOpenid: this.data.friendOpenid, cropId: cropid } }
      })

      if (res.result.success) {
        wx.showToast({ title: '帮忙浇水成功！', icon: 'success' })
        this.setData({ canHelpWater: false })
        // 更新被浇的作物状态
        const lands = [...this.data.lands]
        if (lands[index]) {
          lands[index] = {
            ...lands[index],
            water_count: lands[index].water_count + 1,
            status: res.result.newStatus || lands[index].status
          }
          this.setData({ lands })
        }
      } else {
        wx.showToast({ title: res.result.message, icon: 'none' })
      }
    } catch (e) {
      wx.showToast({ title: '帮忙失败', icon: 'none' })
    }
  }
})
