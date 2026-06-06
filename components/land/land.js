Component({
  properties: {
    land: {
      type: Object,
      value: null
    },
    index: {
      type: Number,
      value: 0
    }
  },

  data: {
    isEmpty: true,
    crop: null,
    canWater: false,
    progress: 0,
    statusText: '',
    showWaterAnim: false
  },

  observers: {
    'land': function(land) {
      if (!land) {
        this.setData({ isEmpty: true, crop: null })
        return
      }

      const crop = land
      const isEmpty = !crop || !crop._id

      if (isEmpty) {
        this.setData({ isEmpty: true, crop: null })
        return
      }

      // 计算进度
      const progress = Math.min(100, Math.round((crop.water_count / crop.mature_days) * 100))

      // 状态文字
      const statusMap = {
        seed: '刚种下',
        sprout: '发芽啦',
        seedling: '小苗苗',
        flower: '开花咯',
        ready: '成熟!',
        dry: '干旱!'
      }

      const today = new Date().toDateString()
      const wateredToday = crop.last_water && new Date(crop.last_water).toDateString() === today
      const canWater = crop.status !== 'ready' && !wateredToday

      this.setData({
        isEmpty: false,
        crop,
        progress,
        statusText: statusMap[crop.status] || '未知',
        canWater
      })
    }
  },

  methods: {
    onTap() {
      if (this.data.isEmpty) {
        this.triggerEvent('plant', { index: this.data.index })
      }
    },

    onWater() {
      if (!this.data.crop) return
      // 显示浇水动画
      this.setData({ showWaterAnim: true })
      setTimeout(() => {
        this.setData({ showWaterAnim: false })
      }, 800)
      this.triggerEvent('water', { index: this.data.index, cropId: this.data.crop._id })
    },

    onHarvest() {
      this.triggerEvent('harvest', { index: this.data.index, cropId: this.data.crop._id })
    }
  }
})
