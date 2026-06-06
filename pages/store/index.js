const app = getApp()

// 商品配置
const goodsConfig = {
  'water-can': { name: '水壶', desc: '立即解救干旱的作物', price: 50, icon: '🪣' },
  'fertilizer': { name: '化肥', desc: '加速作物生长1天', price: 30, icon: '🌱' },
  'shield': { name: '保护罩', desc: '免疫1次干旱', price: 100, icon: '🛡️' },
  'land': { name: '开垦土地', desc: '解锁一块新土地', price: 100, icon: '🏞️' }
}

Page({
  data: {
    userInfo: { gold: 0 },
    goods: Object.entries(goodsConfig).map(([id, cfg]) => ({ id, ...cfg })),
    myItems: []
  },

  onLoad() {
    this.loadData()
  },

  onShow() {
    this.loadData()
  },

  async loadData() {
    try {
      const res = await wx.cloud.callFunction({
        name: 'user',
        data: { action: 'get' }
      })
      const user = res.result
      const gold = user.gold || 0
      const inventory = user.inventory || []

      // 转换库存为商品信息
      const myItems = inventory.map(item => ({
        id: item.id,
        ...goodsConfig[item.id]
      })).filter(item => item.name)

      this.setData({
        'userInfo.gold': gold,
        myItems
      })
    } catch (e) {
      console.error('加载失败', e)
    }
  },

  async buyItem(e) {
    const { id, price } = e.currentTarget.dataset
    const item = goodsConfig[id]
    if (!item) return

    const gold = this.data.userInfo.gold
    if (gold < price) {
      wx.showToast({ title: '金币不足', icon: 'none' })
      return
    }

    wx.showModal({
      title: '确认购买',
      content: `是否花费 ${price} 金币购买「${item.name}」？`,
      success: async (res) => {
        if (res.confirm) {
          try {
            await wx.cloud.callFunction({
              name: 'user',
              data: { action: 'buyItem', data: { itemId: id, price } }
            })
            wx.showToast({ title: '购买成功', icon: 'success' })
            this.loadData()
          } catch (e) {
            wx.showToast({ title: '购买失败', icon: 'none' })
          }
        }
      }
    })
  },

  async useItem(e) {
    const { id } = e.currentTarget.dataset
    const item = goodsConfig[id]
    if (!item) return

    if (id === 'fertilizer') {
      // 化肥：选择对哪个作物使用
      try {
        const cropsRes = await wx.cloud.callFunction({
          name: 'crop',
          data: { action: 'list' }
        })
        const crops = cropsRes.result || []
        if (crops.length === 0) {
          wx.showToast({ title: '还没有作物可使用', icon: 'none' })
          return
        }

        const cropNames = crops.map(c => c.name)
        wx.showActionSheet({
          itemList: cropNames,
          success: async (res) => {
            const cropId = crops[res.tapIndex]._id
            await this.doUseItem(id, cropId)
          }
        })
      } catch (e) {
        wx.showToast({ title: '获取作物失败', icon: 'none' })
      }
    } else if (id === 'land') {
      // 土地解锁
      try {
        await wx.cloud.callFunction({
          name: 'user',
          data: { action: 'useItem', data: { itemId: id } }
        })
        wx.showToast({ title: '土地解锁成功', icon: 'success' })
        this.loadData()
      } catch (e) {
        wx.showToast({ title: '使用失败', icon: 'none' })
      }
    } else if (id === 'water-can') {
      // 水壶：解救干旱的作物
      try {
        const cropsRes = await wx.cloud.callFunction({
          name: 'crop',
          data: { action: 'list' }
        })
        const crops = cropsRes.result || []
        // 只显示干旱的作物
        const dryCrops = crops.filter(c => c.status === 'dry')
        if (dryCrops.length === 0) {
          wx.showToast({ title: '没有干旱的作物', icon: 'none' })
          return
        }

        const cropNames = dryCrops.map(c => c.name)
        wx.showActionSheet({
          itemList: cropNames,
          success: async (res) => {
            const cropId = dryCrops[res.tapIndex]._id
            await wx.cloud.callFunction({
              name: 'user',
              data: { action: 'useWaterCan', data: { cropId } }
            })
            wx.showToast({ title: '解救成功', icon: 'success' })
            this.loadData()
          }
        })
      } catch (e) {
        wx.showToast({ title: '获取作物失败', icon: 'none' })
      }
    } else {
      wx.showToast({ title: '该道具暂未实现', icon: 'none' })
    }
  },

  async doUseItem(itemId, cropId) {
    try {
      await wx.cloud.callFunction({
        name: 'user',
        data: { action: 'useItem', data: { itemId } }
      })
      await wx.cloud.callFunction({
        name: 'crop',
        data: { action: 'useItem', data: { itemId, cropId } }
      })
      wx.showToast({ title: '使用成功', icon: 'success' })
      this.loadData()
    } catch (e) {
      wx.showToast({ title: '使用失败', icon: 'none' })
    }
  },

  onShareAppMessage() {
    return {
      title: '我的农场 - 养成好习惯',
      path: '/pages/index/index'
    }
  }
})
