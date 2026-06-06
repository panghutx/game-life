const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()

// 升级所需经验值（等级 * 100）
const getXpForLevel = (level) => level * 100

// 获取称号
const getTitle = (level) => {
  if (level <= 5) return '农夫学徒'
  if (level <= 10) return '萌芽农人'
  if (level <= 20) return '成长导师'
  if (level <= 30) return '丰收专家'
  return '传奇农场主'
}

// 获取生长状态
const getGrowthStatus = (waterCount, matureDays) => {
  if (waterCount >= matureDays) return 'ready'
  if (waterCount >= 5) return 'flower'
  if (waterCount >= 3) return 'seedling'
  if (waterCount >= 1) return 'sprout'
  return 'seed'
}

exports.main = async (event, context) => {
  const wxContext = cloud.getWXContext()
  const openid = wxContext.OPENID || event.data?.openid
  const { action, data } = event

  // 获取用户（不自动创建，由 login 云函数负责创建）
  const getUser = async () => {
    const res = await db.collection('users').where({ openid }).get()
    if (res.data.length > 0) {
      const user = res.data[0]
      // 确保新字段有默认值
      user.total_crops = user.total_crops || 0
      user.total_harvest = user.total_harvest || 0
      user.total_gold = user.total_gold || 0
      user.max_streak = user.max_streak || 0
      user.inventory = user.inventory || []
      user.land_count = user.land_count || 3
      return user
    }
    // 用户不存在返回 null，不再自动创建
    return null
  }

  switch (action) {
    case 'get': {
      return await getUser()
    }

    case 'getByOpenid': {
      const targetOpenid = event.openid
      const res = await db.collection('users').where({ openid: targetOpenid }).get()
      if (res.data.length > 0) {
        const user = res.data[0]
        user.total_crops = user.total_crops || 0
        user.total_harvest = user.total_harvest || 0
        user.total_gold = user.total_gold || 0
        user.max_streak = user.max_streak || 0
        user.inventory = user.inventory || []
        user.land_count = user.land_count || 3
        return user
      }
      return null
    }

    case 'update': {
      const user = await getUser()
      const updateData = {}
      let leveledUp = false

      if (data.xp) {
        let newXp = user.xp + data.xp
        let newLevel = user.level

        // 检查升级
        while (newXp >= getXpForLevel(newLevel)) {
          newXp -= getXpForLevel(newLevel)
          newLevel++
          leveledUp = true
        }

        updateData.xp = newXp
        updateData.level = newLevel

        if (leveledUp) {
          updateData.title = getTitle(newLevel)
        }
      }

      if (data.gold) {
        updateData.gold = user.gold + data.gold
      }

      if (data.nickname) {
        updateData.nickname = data.nickname
      }

      if (data.avatar !== undefined) {
        updateData.avatar = data.avatar
      }

      if (data.title) {
        updateData.title = data.title
      }

      await db.collection('users').where({ openid }).update({ data: updateData })

      const updated = await getUser()
      return { ...updated, leveledUp }
    }

    case 'getStats': {
      const user = await getUser()
      return {
        totalCrops: user.total_crops || 0,
        totalHarvest: user.total_harvest || 0,
        totalGold: user.total_gold || 0,
        maxStreak: user.max_streak || 0
      }
    }

    case 'updateStats': {
      const user = await getUser()
      const updateData = {}

      if (data.type === 'plant') {
        updateData.total_crops = (user.total_crops || 0) + 1
      } else if (data.type === 'harvest') {
        updateData.total_harvest = (user.total_harvest || 0) + 1
        updateData.total_gold = (user.total_gold || 0) + (data.gold || 0)
      } else if (data.type === 'streak') {
        const newStreak = data.streak || 1
        if (newStreak > (user.max_streak || 0)) {
          updateData.max_streak = newStreak
        }
      }

      if (Object.keys(updateData).length > 0) {
        await db.collection('users').where({ openid }).update({ data: updateData })
      }

      return { success: true }
    }

    case 'buyItem': {
      const user = await getUser()
      const { itemId, price } = data

      if (user.gold < price) {
        return { success: false, message: '金币不足' }
      }

      const inventory = user.inventory || []
      inventory.push({ id: itemId })

      await db.collection('users').where({ openid }).update({
        data: {
          gold: user.gold - price,
          inventory
        }
      })

      return { success: true }
    }

    case 'useItem': {
      const user = await getUser()
      const { itemId } = data
      const inventory = user.inventory || []
      const idx = inventory.findIndex(i => i.id === itemId)

      if (idx === -1) {
        return { success: false, message: '没有这个道具' }
      }

      // 土地解锁
      if (itemId === 'land') {
        const landCount = (user.land_count || 3) + 1
        inventory.splice(idx, 1)
        await db.collection('users').where({ openid }).update({
          data: {
            inventory,
            land_count: landCount
          }
        })
        return { success: true, itemId, landCount }
      }

      inventory.splice(idx, 1)
      await db.collection('users').where({ openid }).update({
        data: { inventory }
      })

      return { success: true, itemId }
    }

    case 'useWaterCan': {
      // 水壶道具：解除作物干旱
      const { cropId } = data
      if (!cropId) {
        return { success: false, message: '作物不存在' }
      }

      // 检查作物是否干旱
      const cropRes = await db.collection('crops').where({ _id: cropId }).get()
      if (cropRes.data.length === 0) {
        return { success: false, message: '作物不存在' }
      }

      const crop = cropRes.data[0]
      if (crop.status !== 'dry') {
        return { success: false, message: '作物没有干旱' }
      }

      // 使用水壶道具
      const user = await getUser()
      const inventory = user.inventory || []
      const waterCanIdx = inventory.findIndex(i => i.id === 'water-can')

      if (waterCanIdx === -1) {
        return { success: false, message: '没有水壶道具' }
      }

      // 扣除道具
      inventory.splice(waterCanIdx, 1)
      await db.collection('users').where({ openid }).update({
        data: { inventory }
      })

      // 恢复作物状态
      const newStatus = getGrowthStatus(crop.water_count, crop.mature_days)
      await db.collection('crops').doc(cropId).update({
        data: {
          status: newStatus,
          last_water: new Date()
        }
      })

      return { success: true, status: newStatus }
    }

    default:
      return await getUser()
  }
}
