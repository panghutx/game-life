const app = getApp()

Page({
  data: {
    visitors: []
  },

  onLoad() {
    this.loadData()
  },

  onShow() {
    this.loadData()
  },

  async loadData() {
    try {
      console.log('getVisitors called')
      const res = await wx.cloud.callFunction({
        name: 'friend',
        data: { action: 'getVisitors' }
      })

      console.log('getVisitors result:', res.result)

      const visitors = (res.result?.visitors || []).map(v => {
        const lastVisit = new Date(v.lastVisit)
        const now = new Date()
        const diff = now - lastVisit
        const hours = Math.floor(diff / (1000 * 60 * 60))
        const days = Math.floor(hours / 24)

        let timeText = ''
        if (days > 0) {
          timeText = `${days}天前`
        } else if (hours > 0) {
          timeText = `${hours}小时前`
        } else {
          timeText = '刚刚'
        }

        return {
          ...v,
          lastVisitText: timeText
        }
      })

      this.setData({ visitors })
    } catch (e) {
      console.error('加载失败', e)
    }
  }
})
