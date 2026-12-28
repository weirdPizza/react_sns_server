const express = require('express');
const router = express.Router(); // 기존 서버랑 연결 안끊기게 해주는 역할
const bcrypt = require("bcrypt");
const jwt = require('jsonwebtoken');
require('dotenv').config();

let connection;
router.setConnection = (conn) => {
    connection = conn;
}


router.post('/join', async (req, res) => {
  const { userId, pwd, name } = req.body;
  const hashPwd = await bcrypt.hash(pwd, Number(process.env.HASH_ROUND));
  try {
    await connection.execute(
      `INSERT INTO TBL_USER(USERID, PWD, NAME) VALUES(:userId, :hashPwd, :name)`, // 문자열이든 숫자든 :stuNo 같이 :로 자동변환해줌.
      [userId, hashPwd, name],
      { autoCommit: true }
    );
    res.json({
        success : true,
        message : "회원가입이 완료되었습니다."
    });
  } catch (error) {
    console.error('에러 발생!', error);
    res.status(500).json({
        success: false,
        message : "서버 오류로 인해 회원가입에 실패하였습니다. 나중에 다시 시도해주세요."
    });
  }
});

router.post('/login', async (req, res) => {
  const { userId, pwd } = req.body;
  try {
    let query =`
        SELECT * FROM TBL_USER WHERE USERID = '${userId}'
    `

    const result = await connection.execute(query);
    //console.log(result.rows);
    const columnNames = result.metaData.map(column => column.name);
    //console.log(columnNames);
    // 쿼리 결과를 JSON 형태로 변환
    const rows = result.rows.map(row => {
      // 각 행의 데이터를 컬럼명에 맞게 매핑하여 JSON 객체로 변환
      const obj = {};
      columnNames.forEach((columnName, index) => {
        obj[columnName] = row[index];
      });
      return obj;
    });
    let message = "";
    let isSuccess = false;
    if(rows.length > 0) {
        let match = await bcrypt.compare(pwd, rows[0].PWD);
        if(match) {
            message = "로그인 성공!"
            isSuccess = true;
            const user = rows[0];
            const token = jwt.sign({userId : user.USERID, name : user.NAME, status : user.STATUS}, process.env.JWT_KEY, {expiresIn : '1h'});
            // 토큰 : 로그인 성공 시 세션처럼 쓸 수 있는
            return res.json({
                success : isSuccess,
                message : message,
                token
            });
        }else{
            message = "비밀번호를 확인해주세요.";
            
        }
    }else{
        message= "없는 아이디 입니다.";

    }

    //console.log(rows); 
    res.json({
        success : isSuccess,
        message : message
    });
  } catch (error) {
    console.error('Error executing query', error);
    res.status(500).json({success: false});
  }
});


router.get("/:userId", async (req, res)=> {
    const {userId} = req.params;
    try {
        let query = `
SELECT U.USERID, NAME, FOLLOWER, FOLLOWING, NVL(CNT, 0) CNT, INTRO FROM TBL_USER U
LEFT JOIN (
    SELECT USERID, COUNT(*) CNT FROM TBL_FEED
    GROUP BY USERID
) T ON U.USERID = T.USERID
WHERE U.USERID = '${userId}'
        `
        let result = await connection.execute(query);
        //console.log(result.rows);
        const columnNames = result.metaData.map(column => column.name);
        //console.log(columnNames);
        // 쿼리 결과를 JSON 형태로 변환
        const rows = result.rows.map(row => {
        // 각 행의 데이터를 컬럼명에 맞게 매핑하여 JSON 객체로 변환
            const obj = {};
            columnNames.forEach((columnName, index) => {
                obj[columnName] = row[index];
            });
            return obj;
        });
        
        let success = true;
        if(rows.length < 1){
            success = false;
        }

        res.json({
            info : rows[0],
            success
        })
    } catch (error) {
        console.error('에러 발생!', error);
        res.status(500).json({
            success: false,
            message : "서버 오류로 인해 정보를 불러오는데 실패했습니다. 나중에 다시 시도해주세요."
        });
    }
})


module.exports = router;