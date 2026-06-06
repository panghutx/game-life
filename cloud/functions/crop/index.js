const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()

// 生长状态映射
const GROWTH_STAGES = ['seed', 'sprout', 'seedling', 'flower', 'ready']
const GROWTH_THRESHOLDS = {
  seed: 0,
  sprout: 1,
  seedling: 3,
  flower: 5,
  // ready 由 mature_days 决定
}

// 奖励配置
const REWARDS = {
  habit: { xp: 10, gold: 5 },
  goal: { xp: 15, gold: 8 },
  task: { xp: 5, gold: 3 }
}

// 成熟天数配置
const MATURE_DAYS = {
  habit: 21,
  goal: 14,
  task: 1
}

// 根据浇水次数获取生长状态
function getGrowthStatus(waterCount, matureDays) {
  if (waterCount >= matureDays) return 'ready'
  if (waterCount >= 5) return 'flower'
  if (waterCount >= 3) return 'seedling'
  if (waterCount >= 1) return 'sprout'
  return 'seed'
}

exports.main = async (event, context) => {
  const wxContext = cloud.getWXContext()
  const openid = wxContext.OPENID
  const { action, data } = event

  const cropCollection = db.collection('crops')

  // 获取用户的作物列表（仅活跃的）
  const getCrops = async () => {
    const res = await cropCollection.where({
      openid,
      status: db.command.neq('harvested')
    }).get()
    return res.data
  }

  // 获取所有作物（包括已收获的）
  const getAllCrops = async () => {
    const res = await cropCollection.where({ openid }).orderBy('created_at', 'desc').get()
    return res.data
  }

  switch (action) {
    case 'list': {
      return await getCrops()
    }

    case 'getByOpenid': {
      const targetOpenid = event.openid
      const res = await cropCollection.where({
        openid: targetOpenid,
        status: db.command.neq('harvested')
      }).get()
      return res.data
    }

    case 'getAll': {
      return await getAllCrops()
    }

    case 'add': {
      const { cropType, name, matureDays } = data
      const mature = matureDays || MATURE_DAYS[cropType] || 7

      const crop = {
        openid,
        crop_type: cropType,
        name: name || '未命名',
        status: 'seed',
        growth_start: new Date(),
        last_water: null,
        water_count: 0,
        mature_days: mature,
        created_at: new Date()
      }

      await cropCollection.add({ data: crop })

      // 更新用户统计
      await cloud.callFunction({
        name: 'user',
        data: { action: 'updateStats', data: { type: 'plant', openid } }
      })

      return { success: true, crop }
    }

    case 'water': {
      const { cropId } = data
      const crops = await getCrops()
      const crop = crops.find(c => c._id === cropId)

      if (!crop) {
        return { success: false, message: '作物不存在' }
      }

      // 检查今天是否已浇水
      const today = new Date().toDateString()
      if (crop.last_water && new Date(crop.last_water).toDateString() === today) {
        return { success: false, message: '今天已经浇过水了，明天再来吧~' }
      }

      // 检查是否干旱（上次浇水是前天或更久，且不是新种的）
      const yesterday = new Date(Date.now() - 86400000).toDateString()
      const lastWaterDate = crop.last_water ? new Date(crop.last_water).toDateString() : null
      // 只有曾经浇过水且超过2天没浇的才算干旱
      const isDry = lastWaterDate !== null && lastWaterDate !== today && lastWaterDate !== yesterday

      let newWaterCount = crop.water_count + 1

      // 干旱恢复：如果干旱需要额外浇水
      if (isDry && crop.status !== 'dry') {
        await cropCollection.doc(cropId).update({
          data: {
            status: 'dry'
          }
        })
        return {
          success: false,
          message: '土地干旱了！需要连续浇2次才能恢复~',
          isDry: true,
          status: 'dry'
        }
      }

      // 如果已经是干旱状态，这次浇水后恢复
      let newStatus
      if (crop.status === 'dry') {
        newStatus = getGrowthStatus(newWaterCount, crop.mature_days)
        await cropCollection.doc(cropId).update({
          data: {
            water_count: newWaterCount,
            last_water: new Date(),
            status: newStatus
          }
        })
        return {
          success: true,
          waterCount: newWaterCount,
          status: newStatus,
          isRecovered: true,
          isReady: newStatus === 'ready'
        }
      }

      newStatus = getGrowthStatus(newWaterCount, crop.mature_days)

      await cropCollection.doc(cropId).update({
        data: {
          water_count: newWaterCount,
          last_water: new Date(),
          status: newStatus
        }
      })

      return {
        success: true,
        waterCount: newWaterCount,
        status: newStatus,
        isReady: newStatus === 'ready'
      }
    }

    case 'harvest': {
      const { cropId } = data
      const crops = await getCrops()
      const crop = crops.find(c => c._id === cropId)

      if (!crop) {
        return { success: false, message: '作物不存在' }
      }

      if (crop.status !== 'ready') {
        return { success: false, message: '作物还没有成熟，再等等吧~' }
      }

      const reward = REWARDS[crop.crop_type] || REWARDS.task

      // 标记为已收获，不删除
      await cropCollection.doc(cropId).update({
        data: {
          status: 'harvested',
          harvested_at: new Date(),
          reward_xp: reward.xp,
          reward_gold: reward.gold
        }
      })

      // 更新用户统计
      await cloud.callFunction({
        name: 'user',
        data: { action: 'updateStats', data: { type: 'harvest', gold: reward.gold, openid } }
      })

      return {
        success: true,
        reward,
        cropName: crop.name,
        cropType: crop.crop_type
      }
    }

    case 'remove': {
      const { cropId } = data
      await cropCollection.doc(cropId).remove()
      return { success: true }
    }

    case 'useItem': {
      const { itemId, cropId } = data

      if (itemId === 'fertilizer' && cropId) {
        // 化肥：加速生长1天
        const crops = await getCrops()
        const crop = crops.find(c => c._id === cropId)
        if (crop) {
          const newWaterCount = crop.water_count + 1
          const newStatus = getGrowthStatus(newWaterCount, crop.mature_days)
          await cropCollection.doc(cropId).update({
            data: {
              water_count: newWaterCount,
              status: newStatus
            }
          })
          return { success: true, itemId, waterCount: newWaterCount, status: newStatus }
        }
        return { success: false, message: '作物不存在' }
      }

      return { success: true, itemId }
    }

    default:
      return { success: false, message: '未知操作' }
  }
}
