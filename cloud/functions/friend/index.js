const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()

// 生成邀请码（纯数字6位）
function generateInviteCode() {
  const random = Math.floor(100000 + Math.random() * 900000)
  return String(random)
}

exports.main = async (event, context) => {
  const wxContext = cloud.getWXContext()
  const openid = wxContext.OPENID
  const action = event.action
  const data = event.data || event

  // 获取或创建用户邀请码
  const getInviteCode = async () => {
    const userRes = await db.collection('users').where({ openid }).get()
    if (userRes.data.length === 0) {
      return null
    }
    const user = userRes.data[0]
    if (user.invite_code) {
      return user.invite_code
    }
    // 生成新邀请码
    const inviteCode = generateInviteCode()
    await db.collection('users').where({ openid }).update({
      data: { invite_code: inviteCode }
    })
    return inviteCode
  }

  // 获取好友列表
  const getFriends = async () => {
    const friendsRes = await db.collection('friends').where({
      openid
    }).get()

    if (friendsRes.data.length === 0) {
      return []
    }

    const friendOpenids = friendsRes.data[0].friends || []
    if (friendOpenids.length === 0) {
      return []
    }

    // 获取好友用户信息
    const friendUsers = []
    for (const friendOpenid of friendOpenids) {
      const userRes = await db.collection('users').where({ openid: friendOpenid }).get()
      if (userRes.data.length > 0) {
        const friend = userRes.data[0]
        // 检查今天是否访问过
        const visitRes = await db.collection('visits').where({
          visitor: openid,
          target: friendOpenid
        }).get()

        let visitedToday = false
        if (visitRes.data.length > 0) {
          const lastVisit = new Date(visitRes.data[0].last_visit)
          const today = new Date().toDateString()
          visitedToday = lastVisit.toDateString() === today
        }

        friendUsers.push({
          openid: friend.openid,
          nickname: friend.nickname,
          avatar: friend.avatar,
          level: friend.level,
          title: friend.title,
          visitedToday
        })
      }
    }
    return friendUsers
  }

  switch (action) {
    case 'getCode': {
      const code = await getInviteCode()
      return { code }
    }

    case 'add': {
      const code = data.code
      if (!code) {
        return { success: false, message: '请输入邀请码' }
      }

      // 不能添加自己
      const myCode = await getInviteCode()
      if (code === myCode) {
        return { success: false, message: '不能添加自己为好友' }
      }

      // 查找被邀请的用户
      const usersRes = await db.collection('users').where({ invite_code: code }).get()
      if (usersRes.data.length === 0) {
        return { success: false, message: '邀请码不存在' }
      }
      const targetOpenid = usersRes.data[0].openid

      // 检查是否已经是好友
      const friendsRes = await db.collection('friends').where({ openid }).get()
      if (friendsRes.data.length > 0) {
        const friends = friendsRes.data[0].friends || []
        if (friends.includes(targetOpenid)) {
          return { success: false, message: '已经是好友了' }
        }
      }

      // 检查是否已经发送过申请
      const requestRes = await db.collection('friend_requests').where({
        from: openid,
        to: targetOpenid,
        status: 'pending'
      }).get()

      if (requestRes.data.length > 0) {
        return { success: false, message: '已发送好友申请，等待对方同意' }
      }

      // 创建好友申请
      await db.collection('friend_requests').add({
        data: {
          from: openid,
          to: targetOpenid,
          status: 'pending',
          created_at: new Date()
        }
      })

      return { success: true, message: '好友申请已发送' }
    }

    case 'getPending': {
      // 获取待处理的好友申请
      const res = await db.collection('friend_requests').where({
        to: openid,
        status: 'pending'
      }).orderBy('created_at', 'desc').get()

      const requests = []
      for (const req of res.data) {
        const userRes = await db.collection('users').where({ openid: req.from }).get()
        if (userRes.data.length > 0) {
          requests.push({
            id: req._id,
            from: req.from,
            nickname: userRes.data[0].nickname,
            avatar: userRes.data[0].avatar,
            level: userRes.data[0].level,
            title: userRes.data[0].title,
            createdAt: req.created_at
          })
        }
      }
      return { requests }
    }

    case 'accept': {
      // 同意好友申请
      const requestId = data.requestId
      if (!requestId) {
        return { success: false, message: '参数错误' }
      }

      // 获取申请信息
      const reqRes = await db.collection('friend_requests').doc(requestId).get()
      if (!reqRes.data || reqRes.data.status !== 'pending') {
        return { success: false, message: '申请不存在或已处理' }
      }

      const fromOpenid = reqRes.data.from

      // 更新申请状态
      await db.collection('friend_requests').doc(requestId).update({
        data: { status: 'accepted' }
      })

      // 添加双向好友关系
      // 更新申请人
      const fromFriendsRes = await db.collection('friends').where({ openid: fromOpenid }).get()
      if (fromFriendsRes.data.length === 0) {
        await db.collection('friends').add({
          data: {
            openid: fromOpenid,
            friends: [openid]
          }
        })
      } else {
        const friends = fromFriendsRes.data[0].friends || []
        if (!friends.includes(openid)) {
          friends.push(openid)
          await db.collection('friends').where({ openid: fromOpenid }).update({
            data: { friends }
          })
        }
      }

      // 更新被申请人
      const toFriendsRes = await db.collection('friends').where({ openid }).get()
      if (toFriendsRes.data.length === 0) {
        await db.collection('friends').add({
          data: {
            openid,
            friends: [fromOpenid]
          }
        })
      } else {
        const friends = toFriendsRes.data[0].friends || []
        if (!friends.includes(fromOpenid)) {
          friends.push(fromOpenid)
          await db.collection('friends').where({ openid }).update({
            data: { friends }
          })
        }
      }

      return { success: true, message: '已添加为好友' }
    }

    case 'reject': {
      // 拒绝好友申请
      const requestId = data.requestId
      if (!requestId) {
        return { success: false, message: '参数错误' }
      }

      await db.collection('friend_requests').doc(requestId).update({
        data: { status: 'rejected' }
      })

      return { success: true, message: '已拒绝' }
    }

    case 'list': {
      const friends = await getFriends()
      return { friends }
    }

    case 'visit': {
      // 访问好友农场，记录访客
      const targetOpenid = data.targetOpenid || event.targetOpenid
      if (!targetOpenid) {
        return { success: false, message: '参数错误' }
      }

      // 检查今天是否已经访问过
      const visitRes = await db.collection('visits').where({
        visitor: openid,
        target: targetOpenid
      }).get()

      const today = new Date().toDateString()

      if (visitRes.data.length > 0) {
        const lastVisit = new Date(visitRes.data[0].last_visit)
        if (lastVisit.toDateString() === today) {
          return { success: false, message: '今天已经访问过了，明天再来吧~' }
        }
        // 更新访问时间
        await db.collection('visits').doc(visitRes.data[0]._id).update({
          data: {
            last_visit: new Date(),
            visit_count: visitRes.data[0].visit_count + 1
          }
        })
      } else {
        // 首次访问
        await db.collection('visits').add({
          data: {
            visitor: openid,
            target: targetOpenid,
            last_visit: new Date(),
            visit_count: 1,
            helpedWater: false
          }
        })
      }

      // 给访问者奖励
      const reward = { gold: 5, xp: 10 }
      await db.collection('users').where({ openid }).update({
        data: {
          gold: db.command.inc(reward.gold),
          xp: db.command.inc(reward.xp)
        }
      })

      return { success: true, reward }
    }

    case 'getVisitors': {
      // 获取访客列表（被谁访问过）
      const res = await db.collection('visits').where({
        target: openid
      }).orderBy('last_visit', 'desc').limit(20).get()

      const visitors = []
      for (const visit of res.data) {
        const userRes = await db.collection('users').where({ openid: visit.visitor }).get()
        if (userRes.data.length > 0) {
          visitors.push({
            visitor: visit.visitor,
            nickname: userRes.data[0].nickname,
            avatar: userRes.data[0].avatar,
            lastVisit: visit.last_visit,
            helpedWater: visit.helpedWater || false
          })
        }
      }
      return { visitors }
    }

    case 'checkHelp': {
      // 检查今天是否帮好友浇过水
      const targetOpenid = data.targetOpenid

      if (!targetOpenid) {
        return { helpedToday: false }
      }

      const res = await db.collection('help').where({
        helper: openid,
        target: targetOpenid
      }).get()

      if (res.data.length > 0) {
        const lastHelp = new Date(res.data[0].last_help)
        const today = new Date().toDateString()
        return { helpedToday: lastHelp.toDateString() === today }
      }
      return { helpedToday: false }
    }

    case 'helpWater': {
      // 帮好友浇水
      const targetOpenid = data.targetOpenid
      if (!targetOpenid) {
        return { success: false, message: '参数错误' }
      }

      // 检查今天是否已经帮过
      const helpRes = await db.collection('help').where({
        helper: openid,
        target: targetOpenid
      }).get()

      const today = new Date().toDateString()

      if (helpRes.data.length > 0) {
        const lastHelp = new Date(helpRes.data[0].last_help)
        if (lastHelp.toDateString() === today) {
          return { success: false, message: '今天已经帮过好友了，明天再来吧~' }
        }
        // 更新浇水时间
        await db.collection('help').doc(helpRes.data[0]._id).update({
          data: { last_help: new Date() }
        })
      } else {
        // 首次帮忙
        await db.collection('help').add({
          data: {
            helper: openid,
            target: targetOpenid,
            last_help: new Date()
          }
        })
      }

      // 给帮助者奖励
      const reward = { gold: 2, xp: 5 }
      await db.collection('users').where({ openid }).update({
        data: {
          gold: db.command.inc(reward.gold),
          xp: db.command.inc(reward.xp)
        }
      })

      return { success: true, reward }
    }

    case 'helpWaterSingle': {
      // 帮好友浇一株作物
      const targetOpenid = data.targetOpenid
      const cropId = data.cropId
      if (!targetOpenid || !cropId) {
        return { success: false, message: '参数错误' }
      }

      // 检查今天是否已经帮过
      const helpRes = await db.collection('help').where({
        helper: openid,
        target: targetOpenid
      }).get()

      const today = new Date().toDateString()

      if (helpRes.data.length > 0) {
        const lastHelp = new Date(helpRes.data[0].last_help)
        if (lastHelp.toDateString() === today) {
          return { success: false, message: '今天已经帮好友浇过水了，明天再来吧~' }
        }
        // 更新浇水时间
        await db.collection('help').doc(helpRes.data[0]._id).update({
          data: { last_help: new Date() }
        })
      } else {
        // 首次帮忙
        await db.collection('help').add({
          data: {
            helper: openid,
            target: targetOpenid,
            last_help: new Date()
          }
        })
      }

      // 更新访客记录的浇水状态
      const visitRes = await db.collection('visits').where({
        visitor: openid,
        target: targetOpenid
      }).get()

      if (visitRes.data.length > 0) {
        await db.collection('visits').doc(visitRes.data[0]._id).update({
          data: { helpedWater: true }
        })
      }

      // 给好友的作物浇水
      const cropRes = await db.collection('crops').doc(cropId).get()
      if (!cropRes.data) {
        return { success: false, message: '作物不存在' }
      }

      const crop = cropRes.data
      const newWaterCount = (crop.water_count || 0) + 1
      const newStatus = newWaterCount >= crop.mature_days ? 'ready' : 'sprout'

      await db.collection('crops').doc(cropId).update({
        data: {
          water_count: newWaterCount,
          last_water: new Date(),
          status: newStatus
        }
      })

      // 给帮助者奖励
      const reward = { gold: 2, xp: 5 }
      await db.collection('users').where({ openid }).update({
        data: {
          gold: db.command.inc(reward.gold),
          xp: db.command.inc(reward.xp)
        }
      })

      return { success: true, reward, newStatus }
    }

    default:
      return { success: false, message: '未知操作' }
  }
}
