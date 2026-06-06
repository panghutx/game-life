const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()

exports.main = async (event, context) => {
  const wxContext = cloud.getWXContext()
  const openid = wxContext.OPENID
  const { action, nickName, avatarUrl } = event

  // 处理注销账号
  if (action === 'deleteAccount') {
    if (!openid) {
      return { success: false, message: '未登录' }
    }
    try {
      // 删除 users 集合中的用户记录
      const userRes = await db.collection('users').where({ openid }).remove()
      // 删除 crops 集合中的作物记录
      const cropRes = await db.collection('crops').where({ openid }).remove()

      console.log('deleteAccount - users:', userRes)
      console.log('deleteAccount - crops:', cropRes)

      return {
        success: true,
        usersDeleted: userRes.deleted || 0,
        cropsDeleted: cropRes.deleted || 0
      }
    } catch (e) {
      console.error('deleteAccount error:', e)
      return { success: false, message: e.message || '删除失败' }
    }
  }

  // 默认登录逻辑
  // 检查用户是否已存在
  const userRes = await db.collection('users').where({ openid }).get()

  if (userRes.data.length === 0) {
    // 新用户，创建用户记录
    await db.collection('users').add({
      data: {
        openid,
        nickname: nickName || '农夫',
        avatar: avatarUrl || '',
        title: '农夫学徒',
        level: 1,
        xp: 0,
        gold: 0,
        total_crops: 0,
        total_harvest: 0,
        total_gold: 0,
        max_streak: 0,
        inventory: [],
        land_count: 3,
        created_at: new Date()
      }
    })
  } else if (nickName && userRes.data[0].nickname !== nickName) {
    // 老用户登录，同步微信昵称（防止微信昵称变了）
    await db.collection('users').where({ openid }).update({
      data: {
        nickname: nickName,
        avatar: avatarUrl || userRes.data[0].avatar
      }
    })
  }

  return {
    openid,
    appid: wxContext.APPID,
    unionid: wxContext.UNIONID,
  }
}
