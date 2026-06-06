const app = getApp()

Page({
  data: {
    landIndex: 0,
    selectedType: '',
    cropName: '',
    goalDays: ''
  },

  onLoad(options) {
    if (options.index) {
      this.setData({ landIndex: parseInt(options.index) })
    }
  },

  selectType(e) {
    const { type } = e.currentTarget.dataset
    this.setData({ selectedType: type })
  },

  onNameInput(e) {
    this.setData({ cropName: e.detail.value })
  },

  onGoalDaysInput(e) {
    this.setData({ goalDays: e.detail.value })
  },

  async doPlant() {
    const { selectedType, cropName, landIndex, goalDays } = this.data

    if (!selectedType || !cropName) {
      wx.showToast({ title: '请选择类型并输入名称', icon: 'none' })
      return
    }

    if (selectedType === 'goal' && !goalDays) {
      wx.showToast({ title: '请输入目标天数', icon: 'none' })
      return
    }

    wx.showLoading({ title: '播种中...' })

    try {
      const res = await wx.cloud.callFunction({
        name: 'crop',
        data: {
          action: 'add',
          data: {
            cropType: selectedType,
            name: cropName.trim(),
            matureDays: selectedType === 'goal' ? parseInt(goalDays) : undefined
          }
        }
      })

      wx.hideLoading()

      if (res.result.success) {
        wx.showToast({
          title: '播种成功！',
          icon: 'success'
        })
        setTimeout(() => {
          wx.navigateBack()
        }, 1500)
      } else {
        wx.showToast({ title: '播种失败', icon: 'none' })
      }
    } catch (e) {
      wx.hideLoading()
      console.error('播种失败', e)
      wx.showToast({ title: '播种失败', icon: 'none' })
    }
  },

  onShareAppMessage() {
    return {
      title: '我的农场 - 养成好习惯',
      path: '/pages/index/index'
    }
  }
})
